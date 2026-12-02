/* Render a prepared modern seat distribution. Seat calculation belongs to elections.js. */
(function (window) {
  "use strict";

  function render(projection, partyDefinitions, chartClass, partyLabels) {
    if (!projection || !projection.eligible || !projection.eligible.length) {
      return '<p class="parliament-empty">No party currently reaches the 5% threshold.</p>';
    }
    var radii = [];
    for (var row = 0; row < 9; row++) radii.push(76 + row * 16);
    var sum = radii.reduce(function (total, radius) { return total + radius; }, 0);
    var counts = radii.map(function (radius) { return Math.floor(projection.seatTotal * radius / sum); });
    for (var left = projection.seatTotal - counts.reduce(function (a, b) { return a + b; }, 0), i = 0; left > 0; left--, i++) counts[8 - (i % 9)]++;
    var dots = {};
    var seatOrder = 0;
    var parties = projection.eligible.slice();
    var boundaries = [];
    var cumulativeSeats = 0;
    parties.forEach(function (id) {
      cumulativeSeats += Math.max(0, Number(projection.seats[id]) || 0);
      boundaries.push(cumulativeSeats / (Number(projection.seatTotal) || 1));
    });
    radii.forEach(function (radius, row) {
      for (var seat = 0; seat < counts[row]; seat++) {
        var angle = Math.PI - (seat + 0.5) * Math.PI / counts[row];
        var wedge = (seat + 0.5) / counts[row];
        var partyIndex = boundaries.findIndex(function (end) { return wedge <= end; });
        if (partyIndex < 0) partyIndex = parties.length - 1;
        var id = parties[partyIndex];
        var party = partyDefinitions[id] || { name: id, color: "#777" };
        var color = document.body.classList.contains("dark-mode") && ["cdu", "csu"].indexOf(id) !== -1 ? "#d0d0d0" : party.color;
        if (!dots[id]) dots[id] = [];
        dots[id].push('<circle cx="' + (240 + radius * Math.cos(angle)).toFixed(1) + '" cy="' + (238 - radius * Math.sin(angle)).toFixed(1) + '" r="3.05" fill="' + color + '" stroke="#777" stroke-width=".55" class="parliament-seat" style="--seat-index:' + (seatOrder++) + '"><title>' + escapeHtml(party.name) + ': ' + projection.seats[id] + ' seats</title></circle>');
      }
    });
    var groupSeatsBefore = 0;
    var groups = parties.map(function(id) {
      var party = partyDefinitions[id] || { name: id, color: "#777" };
      var label = partyLabels && partyLabels[id];
      var labelColor = document.body.classList.contains("dark-mode") && ["cdu", "csu", "ucd"].indexOf(id) !== -1 ? "#d0d0d0" : party.color;
      var labelMarkup = label ? '<text class="parliament-party-name" x="' + label.x + '" y="' + label.y + '" text-anchor="' + label.anchor + '" fill="' + labelColor + '">' + escapeHtml(label.text) + '</text>' : '';
      var seats = Math.max(0, Number(projection.seats[id]) || 0);
      var start = Math.PI - Math.PI * groupSeatsBefore / (Number(projection.seatTotal) || 1);
      var end = Math.PI - Math.PI * (groupSeatsBefore + seats) / (Number(projection.seatTotal) || 1);
      var x1 = 240 + 228 * Math.cos(start), y1 = 238 - 228 * Math.sin(start);
      var x2 = 240 + 228 * Math.cos(end), y2 = 238 - 228 * Math.sin(end);
      var largeArc = start - end > Math.PI ? 1 : 0;
      var hitArea = '<path class="parliament-party-hit-area" d="M240 238 L' + x1.toFixed(1) + ' ' + y1.toFixed(1) + ' A228 228 0 ' + largeArc + ' 1 ' + x2.toFixed(1) + ' ' + y2.toFixed(1) + ' Z"/>';
      groupSeatsBefore += seats;
      return '<g class="parliament-party-group">' + hitArea + (dots[id] || []).join("") + labelMarkup + '<title>' + escapeHtml(party.name) + ': ' + seats + ' seats</title></g>';
    }).join("");
    return '<svg class="parliament-chart ' + (chartClass || 'parliament-semicircle') + '" viewBox="0 0 480 264" role="img" aria-label="Parliament with ' + projection.seatTotal + ' seats"><title>Parliament seat distribution</title><path d="M42 238 A198 198 0 0 1 438 238" class="parliament-outline" />' + groups + '</svg>';
  }

  function renderProjection(entries, threshold, partyDefinitions) {
    threshold = Math.max(0, Math.min(100, Number(threshold) || 5));
    entries = entries.filter(function (entry) {
      return entry.id !== "other" && Number(entry.share) > threshold;
    });
    var centerX = 240, centerY = 218, outer = 180, inner = 98;
    var angle = Math.PI;
    var colors = partyDefinitions || {};
    function point(radius, radians) {
      return [centerX + radius * Math.cos(radians), centerY - radius * Math.sin(radians)];
    }
    function coords(pair) { return pair.map(function (n) { return n.toFixed(2); }).join(","); }
    function arcPath(start, end) {
      var a = point(outer, start), b = point(outer, end), c = point(inner, end), d = point(inner, start);
      var large = start - end > Math.PI ? 1 : 0;
      return 'M' + coords(a) + ' A' + outer + ' ' + outer + ' 0 ' + large + ' 1 ' + coords(b) +
        ' L' + coords(c) + ' A' + inner + ' ' + inner + ' 0 ' + large + ' 0 ' + coords(d) + ' Z';
    }
    var total = entries.reduce(function (sum, entry) { return sum + Math.max(0, Number(entry.share) || 0); }, 0) || 100;
    var parts = ['<svg class="parliament-chart projected-half-donut" viewBox="0 0 480 270" role="img" aria-label="Projected vote shares above the 5% threshold shown as a half-donut">', '<title>Projected vote shares above the 5% threshold</title>'];
    entries.forEach(function (entry) {
      var share = Math.max(0, Number(entry.share) || 0);
      if (!share) return;
      var next = angle - Math.PI * share / total;
      var party = colors[entry.id] || { name: entry.label || entry.id, color: '#777' };
      parts.push('<path d="' + arcPath(angle, next) + '" fill="' + escapeHtml(party.color) + '" stroke="var(--content-bg-color)" stroke-width="2"><title>' + escapeHtml(party.name || entry.label || entry.id) + ': ' + share.toFixed(1) + '%</title></path>');
      angle = next;
    });
    parts.push('</svg>');
    return parts.join('');
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, function (character) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[character];
    });
  }

  function renderResult(result, partyDefinitions, heading, selectedParties, coalitionState) {
    if (!result) return "";
    partyDefinitions = partyDefinitions || {};
    var displayResult = Object.assign({}, result, {
      eligible: (result.eligible || []).slice(),
      seats: Object.assign({}, result.seats)
    });
    var displayParties = Object.assign({}, partyDefinitions);
    coalitionState = coalitionState || {};
    var unionUnified = !!coalitionState.union_unified || displayResult.eligible.indexOf("ucd") !== -1;
    var unionAllied = !unionUnified && coalitionState.union_alliance_active === 1 &&
      (displayResult.eligible.indexOf("cdu") !== -1 || displayResult.eligible.indexOf("csu") !== -1);
    var selectionGroups = {};
    if (unionUnified) {
      displayResult.seats.ucd = Number(displayResult.seats.ucd) || (Number(displayResult.seats.cdu) || 0) + (Number(displayResult.seats.csu) || 0);
      displayResult.eligible = displayResult.eligible.filter(function (id) { return id !== "cdu" && id !== "csu"; });
      if (displayResult.seats.ucd > 0) displayResult.eligible.push("ucd");
      delete displayResult.seats.cdu; delete displayResult.seats.csu;
      displayParties.ucd = Object.assign({}, partyDefinitions.ucd || partyDefinitions.cdu || {}, { name: "UCD" });
      selectionGroups.ucd = ["ucd"];
    } else if (unionAllied) {
      displayResult.seats.cdu = (Number(displayResult.seats.cdu) || 0) + (Number(displayResult.seats.csu) || 0);
      delete displayResult.seats.csu;
      displayResult.eligible = displayResult.eligible.filter(function (id) { return id !== "cdu" && id !== "csu"; });
      if (displayResult.seats.cdu > 0) displayResult.eligible.push("cdu");
      displayParties.cdu = Object.assign({}, partyDefinitions.cdu, { name: "CDU/CSU" });
      selectionGroups.cdu = ["cdu", "csu"];
    }
    var leftToRight = { die_linke: 0, spd: 1, greens: 2, fdp: 3, cdu: 4, csu: 4, ucd: 4, afd: 5 };
    var eligible = displayResult.eligible.slice().sort(function (a, b) {
      var rankA = Object.prototype.hasOwnProperty.call(leftToRight, a) ? leftToRight[a] : 99;
      var rankB = Object.prototype.hasOwnProperty.call(leftToRight, b) ? leftToRight[b] : 99;
      return rankA - rankB || String(a).localeCompare(String(b));
    });
    displayResult.eligible = eligible;
    var partyLabels = {};
    var cumulative = 0;
    eligible.forEach(function(id) {
      var party = displayParties[id] || { name: id, color: "#777777" };
      var seats = Number(displayResult.seats[id]) || 0;
      var angle = Math.PI - Math.PI * (cumulative + seats / 2) / (Number(displayResult.seatTotal) || 1);
      var x = 240 + 218 * Math.cos(angle), y = 238 - 218 * Math.sin(angle);
      partyLabels[id] = { x:x.toFixed(1), y:y.toFixed(1), anchor:x < 230 ? "start" : x > 250 ? "end" : "middle",
        text:(party.name || id) + " " + seats };
      cumulative += seats;
    });
    var chart = render(displayResult, displayParties, 'election-parliament-chart', partyLabels);
    var selectedSeats = selectedParties ? selectedParties.reduce(function(total, id) {
      return total + (Number(result.seats[id]) || 0);
    }, 0) : null;
    var majority = Math.floor((Number(result.seatTotal) || 0) / 2) + 1;
    selectedSeats = selectedSeats === null ? 0 : selectedSeats;
    var summary = selectedSeats + ' of ' + result.seatTotal + ' seats · ' + (selectedSeats >= majority
        ? 'majority reached (' + majority + ' needed)'
        : (majority - selectedSeats) + ' more needed for a majority (' + majority + ' needed)');
    return '<section class="party-panel parliament-result"><h3>' + escapeHtml(heading || "Elected Bundestag") + '</h3>' +
      chart + '<p id="parliament-coalition-seat-summary" class="parliament-coalition-seat-summary">' + escapeHtml(summary) + '</p></section>';
  }

  function renderLegacy(targetId, rows, colors) {
    var target = document.getElementById(targetId);
    if (!target || !Array.isArray(rows)) return;
    colors = colors || {};
    var seats = {};
    var eligible = [];
    var partyDefinitions = {};
    var seatTotal = 0;
    rows.forEach(function (row) {
      var count = Math.max(0, Math.floor(Number(row.seats) || 0));
      if (!count) return;
      seats[row.id] = count;
      eligible.push(row.id);
      seatTotal += count;
      partyDefinitions[row.id] = { name: row.legend || row.name || row.id, color: colors[row.id] || "#777777" };
    });
    target.innerHTML = render({ seats: seats, eligible: eligible, seatTotal: seatTotal }, partyDefinitions);
  }

  window.modernParliament = { render: render, renderProjection: renderProjection, renderResult: renderResult, renderLegacy: renderLegacy };
}(window));
