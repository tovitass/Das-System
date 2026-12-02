#!/usr/bin/env python3
"""Convert safe, quality-only on-arrival JavaScript blocks to Dendry actions.

The converter intentionally supports a small JavaScript subset. It refuses
branches whose condition can be changed by an action in that same branch,
since Dendry evaluates each conditional action separately.
"""
import argparse
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SCENES = ROOT / "source" / "scenes"
BLOCK = re.compile(r"(?m)^(on-arrival|on-departure):\s*\{!\s*(.*?)\s*!}", re.S)
ASSIGNMENT = re.compile(
    r"Q(?:\.([A-Za-z_]\w*)|\[['\"]([A-Za-z_]\w*)['\"]\])"
    r"\s*(=|\+=|-=|\*=|/=)\s*(.*?)\s*;?$"
)
QUALITY_REF = re.compile(r"Q(?:\.([A-Za-z_]\w*)|\[['\"]([A-Za-z_]\w*)['\"]\])")
FALLBACK_ZERO = re.compile(
    r"\(?\s*Q(?:\.([A-Za-z_]\w*)|\[['\"]([A-Za-z_]\w*)['\"]\])"
    r"\s*\|\|\s*0\s*\)?"
)


def dendry_logic(code):
    """Translate the conservative JavaScript predicate subset to Dendry."""
    s = code.strip()
    if re.search(r"\?", s) or re.search(r"\|\|\s*['\"]", s):
        return None
    s = re.sub(r"^return\s+", "", s)
    s = re.sub(r";\s*$", "", s)
    s = re.sub(
        r"String\(Q\.([A-Za-z_][A-Za-z0-9_]*)\s*\|\|\s*''\)\.toLowerCase\(\)\s*===\s*'([A-Za-z0-9_-]+)'",
        r"Q.\1 === '\2'", s)
    s = re.sub(r"!!Q\.([A-Za-z_][A-Za-z0-9_]*)", r"Q.\1", s)
    if re.search(r"\b(?:String|Number|Math)\s*\(|\.map\(|\.some\(|\.reduce\(|\bwindow\b|\b[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)+\s*\(", s):
        return None
    s = re.sub(r"Q\[['\"]([A-Za-z0-9_-]+)['\"]\]", r"Q.\1", s)
    s = re.sub(r"Q\.([A-Za-z_][A-Za-z0-9_]*)", r"\1", s)
    s = re.sub(r"\(([^()]*)\s*\|\|\s*0\)", r"\1", s)
    s = re.sub(r"\(\s*(next_election_time|next_election_year)\s*\|\|\s*9999\)", r"\1", s)
    s = re.sub(r"\(\s*next_election_month\s*\|\|\s*13\)", "next_election_month", s)
    s = s.replace("===", "=").replace("!==", "!=")
    s = re.sub(r"!(?!=)", "not ", s)
    s = s.replace("&&", " and ").replace("||", " or ")
    if re.search(r"\bnot\s+not\b|[{};]", s):
        return None
    return s


def matching_end(text, start, opening, closing):
    if start >= len(text) or text[start] != opening:
        return None
    depth = 0
    quote = None
    escaped = False
    for index in range(start, len(text)):
        char = text[index]
        if quote:
            if escaped:
                escaped = False
            elif char == "\\":
                escaped = True
            elif char == quote:
                quote = None
        elif char in ("'", '"'):
            quote = char
        elif char == opening:
            depth += 1
        elif char == closing:
            depth -= 1
            if depth == 0:
                return index
    return None


def strip_comments(code):
    output = []
    quote = None
    escaped = False
    index = 0
    had_comment = False
    while index < len(code):
        char = code[index]
        if quote:
            output.append(char)
            if escaped:
                escaped = False
            elif char == "\\":
                escaped = True
            elif char == quote:
                quote = None
            index += 1
            continue
        if char in ("'", '"'):
            quote = char
            output.append(char)
            index += 1
            continue
        if code.startswith("//", index):
            had_comment = True
            end = code.find("\n", index)
            index = len(code) if end < 0 else end + 1
            output.append("\n")
            continue
        if code.startswith("/*", index):
            had_comment = True
            end = code.find("*/", index + 2)
            if end < 0:
                return None, True
            index = end + 2
            output.append(" ")
            continue
        output.append(char)
        index += 1
    return "".join(output), had_comment


def native_expression(expression):
    expression = FALLBACK_ZERO.sub(lambda m: m.group(1) or m.group(2), expression)
    expression = QUALITY_REF.sub(lambda m: m.group(1) or m.group(2), expression).strip()
    tokens = re.findall(
        r"\d+(?:\.\d+)?|[A-Za-z_]\w*|\"(?:[^\"\\]|\\.)*\"|"
        r"'(?:[^'\\]|\\.)*'|[()+*/%-]",
        expression,
    )
    if "".join(tokens).replace(" ", "") != re.sub(r"\s+", "", expression):
        return None
    # The remaining identifiers are quality names or boolean/null literals.
    if any(name in expression for name in ("Math", "window", "document", "this", "toFixed", "toLowerCase")):
        return None
    return expression


def parse_block(code):
    code, had_comment = strip_comments(code.strip())
    # Comments carry authoring context. Leave those blocks untouched.
    if code is None or had_comment:
        return None
    actions = []
    index = 0
    while index < len(code):
        while index < len(code) and (code[index].isspace() or code[index] == ";"):
            index += 1
        if index >= len(code):
            break

        if code.startswith("if", index) and (index + 2 == len(code) or not (code[index + 2].isalnum() or code[index + 2] == "_")):
            open_paren = index + 2
            while open_paren < len(code) and code[open_paren].isspace():
                open_paren += 1
            close_paren = matching_end(code, open_paren, "(", ")")
            if close_paren is None:
                return None
            condition_source = code[open_paren + 1:close_paren].strip()
            condition = dendry_logic("return " + condition_source + ";")
            if condition is None:
                return None
            body_start = close_paren + 1
            while body_start < len(code) and code[body_start].isspace():
                body_start += 1
            body_end = matching_end(code, body_start, "{", "}")
            if body_end is None:
                return None
            body = code[body_start + 1:body_end]
            statements = [item.strip() for item in body.split(";") if item.strip()]
            if not statements or any(re.search(r"\b(if|else|for|while|return|var|let|const)\b", item) for item in statements):
                return None
            condition_qualities = {
                match.group(1) or match.group(2)
                for match in QUALITY_REF.finditer(condition_source)
            }
            branch_actions = []
            for statement in statements:
                assignment = ASSIGNMENT.fullmatch(statement)
                if not assignment:
                    return None
                target = assignment.group(1) or assignment.group(2)
                if target in condition_qualities:
                    return None
                value = native_expression(assignment.group(4))
                if value is None:
                    return None
                branch_actions.append(
                    f"{target} {assignment.group(3)} {value} if {condition}"
                )
            actions.extend(branch_actions)
            index = body_end + 1
            if re.match(r"\s*else\b", code[index:]):
                return None
            continue

        end = index
        quote = None
        escaped = False
        depth = 0
        while end < len(code):
            char = code[end]
            if quote:
                if escaped:
                    escaped = False
                elif char == "\\":
                    escaped = True
                elif char == quote:
                    quote = None
            elif char in ("'", '"'):
                quote = char
            elif char == "(":
                depth += 1
            elif char == ")":
                depth -= 1
            elif char == ";" and depth == 0:
                break
            end += 1
        statement = code[index:end].strip()
        assignment = ASSIGNMENT.fullmatch(statement)
        if not assignment:
            return None
        value = native_expression(assignment.group(4))
        if value is None:
            return None
        target = assignment.group(1) or assignment.group(2)
        actions.append(f"{target} {assignment.group(3)} {value}")
        index = end + 1

    return actions or None


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--apply", action="store_true", help="write eligible conversions to source")
    args = parser.parse_args()
    changes = []
    for path in sorted(SCENES.rglob("*.dry")):
        original = path.read_text(encoding="utf-8")
        def convert(match):
            actions = parse_block(match.group(2))
            if not actions:
                return match.group(0)
            changes.append((path, actions))
            return match.group(1) + ": " + "; ".join(actions)
        updated = BLOCK.sub(convert, original)
        if args.apply and updated != original:
            path.write_text(updated, encoding="utf-8")
    print(f"{'Converted' if args.apply else 'Can convert'} {len(changes)} action blocks across {len({p for p, _ in changes})} files.")
    if changes and not args.apply:
        print("Review eligibility with this command, then pass --apply to write.")


if __name__ == "__main__":
    main()
