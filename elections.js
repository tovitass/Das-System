/* Modern polling, election results, and Bundestag seat allocation. */
(function (window) {
  "use strict";

  var DEFAULT_SEATS = 598;
  var THRESHOLD = 5;
  var ECONOMIC_POLLING_MULTIPLIER = 4;
  var STARTING_SHARES = {
    die_linke: 8, bsw: 0, greens: 23, spd: 13, fdp: 9,
    cdu: 21.6, csu: 5.4, ucd: 0, afd: 14, other: 6
  };
  var REGION_WEIGHTS = { west: 80.8, east: 19.2 };
  var SETTLEMENT_WEIGHTS = { urban: 82, rural: 18 };
  // The supplied age figures describe 85.3% of the full population. Normalize
  // the complete 16+ age set so it represents 100% of the modeled electorate.
  var AGE_WEIGHTS = { age_16_19: 3.9, age_20_39: 24.2, age_40_59: 26.3, age_60_79: 23.9, age_80_plus: 7 };
  var AGE_TOTAL = Object.keys(AGE_WEIGHTS).reduce(function (sum, key) { return sum + AGE_WEIGHTS[key]; }, 0);
  // 2017 second-vote profiles supplied for the two geographic and five age
  // groups. Urban/rural profiles are explicitly modeled estimates.
  var REGION_PROFILES = {
    west: { union: 29, spd: 14, greens: 24, afd: 10, fdp: 9, die_linke: 7, other: 7 },
    east: { union: 20, spd: 11, greens: 14, afd: 24, fdp: 7, die_linke: 14, other: 10 }
  };
  var SETTLEMENT_PROFILES = {
    urban: { union: 24, spd: 13, greens: 27, afd: 11, fdp: 9, die_linke: 10, other: 6 },
    rural: { union: 30, spd: 14, greens: 17, afd: 17, fdp: 9, die_linke: 7, other: 6 }
  };
  var AGE_PROFILES = {
    age_16_19: { union: 15, spd: 10, greens: 35, afd: 8, fdp: 12, die_linke: 12, other: 8 },
    age_20_39: { union: 20, spd: 11, greens: 31, afd: 12, fdp: 11, die_linke: 9, other: 6 },
    age_40_59: { union: 27, spd: 14, greens: 20, afd: 15, fdp: 9, die_linke: 8, other: 7 },
    age_60_79: { union: 36, spd: 17, greens: 17, afd: 12, fdp: 7, die_linke: 7, other: 4 },
    age_80_plus: { union: 42, spd: 20, greens: 12, afd: 10, fdp: 5, die_linke: 6, other: 5 }
  };
  var PROFILE_AXES = [REGION_PROFILES, SETTLEMENT_PROFILES, AGE_PROFILES];
  var POLLING_2017 = {
    shares: { die_linke: 9, bsw: 0, greens: 9, spd: 20, fdp: 5, cdu: 31, csu: 6, ucd: 0, afd: 15, other: 5 },
    region: {
      west: { union: 39, spd: 21, afd: 12, greens: 10, die_linke: 7, fdp: 6, other: 5 },
      east: { union: 29, spd: 17, afd: 23, greens: 6, die_linke: 17, fdp: 3, other: 5 }
    },
    settlement: {
      urban: { union: 33, spd: 21, afd: 14, greens: 13, die_linke: 10, fdp: 5, other: 4 },
      rural: { union: 41, spd: 19, afd: 16, greens: 5, die_linke: 7, fdp: 5, other: 7 }
    },
    age: {
      age_16_19: { union: 25, spd: 20, afd: 12, greens: 16, die_linke: 15, fdp: 7, other: 5 },
      age_20_39: { union: 29, spd: 19, afd: 16, greens: 13, die_linke: 12, fdp: 6, other: 5 },
      age_40_59: { union: 36, spd: 20, afd: 19, greens: 8, die_linke: 9, fdp: 5, other: 3 },
      age_60_79: { union: 44, spd: 21, afd: 11, greens: 5, die_linke: 8, fdp: 5, other: 6 },
      age_80_plus: { union: 48, spd: 23, afd: 8, greens: 4, die_linke: 7, fdp: 4, other: 6 }
    }
  };
  var LEGACY_DEMOGRAPHIC_PREFIXES = ["workers_", "old_middle_", "new_middle_", "rural_", "unemployed_", "catholics_"];

  function pollingProfileFor(qualities) {
    if (Number(qualities.polling_start_year) === 2017) return POLLING_2017;
    return { shares: STARTING_SHARES, region: REGION_PROFILES, settlement: SETTLEMENT_PROFILES, age: AGE_PROFILES };
  }

  function demographicSegments() {
    // Use the product of the three independent axis shares for each of the 20 cells.
    var segments = [];
    Object.keys(REGION_WEIGHTS).forEach(function (region) {
      Object.keys(SETTLEMENT_WEIGHTS).forEach(function (settlement) {
        Object.keys(AGE_WEIGHTS).forEach(function (age) {
          segments.push({
            key: region + "_" + settlement + "_" + age,
            region: region,
            settlement: settlement,
            age: age,
            weight: REGION_WEIGHTS[region] / 100 * SETTLEMENT_WEIGHTS[settlement] / 100 * AGE_WEIGHTS[age] / AGE_TOTAL
          });
        });
      });
    });
    return segments;
  }

  function initializeDemographics(qualities) {
    var ids = Array.isArray(qualities.parties) ? qualities.parties : window.partySystem.activeIds();
    var groups = ["west", "east", "urban", "rural"].concat(Object.keys(AGE_WEIGHTS));
    var supportGroups = groups.concat(["national"]);
    if (Number(qualities.demographic_model_version) !== 2) {
      supportGroups.forEach(function (group) {
        ids.forEach(function (id) { qualities[group + "_" + id] = 0; });
      });
      // Remove saved legacy cohort values so they cannot influence the new model.
      Object.keys(qualities).forEach(function (key) {
        var prefix = LEGACY_DEMOGRAPHIC_PREFIXES.filter(function (item) { return key.indexOf(item) === 0; })[0];
        if (!prefix) return;
        var suffix = key.slice(prefix.length);
        var activeSupportIds = ids.some(function (id) {
          return suffix === id || suffix === id + "_normalized" || suffix === id + "_display";
        });
        var derivedSupportId = /_(normalized|display)$/.test(suffix);
        var legacyCohortSupportId = prefix !== "rural_" && /^[a-z][a-z0-9_]*$/.test(suffix);
        var isSupport = activeSupportIds || derivedSupportId || legacyCohortSupportId;
        var preserveCurrentRuralPartySupport = prefix === "rural_" && ids.indexOf(suffix) !== -1;
        if (isSupport && !preserveCurrentRuralPartySupport) delete qualities[key];
      });
      ["workers", "old_middle", "new_middle", "rural", "catholics"].forEach(function (key) { delete qualities[key]; });
      delete qualities.classes;
      delete qualities.old_demographics;
      qualities.demographic_model_version = 2;
    } else {
      supportGroups.forEach(function (group) {
        ids.forEach(function (id) {
          var key = group + "_" + id;
          if (!isFinite(Number(qualities[key]))) qualities[key] = 0;
        });
      });
    }
    qualities.demographic_groups = groups;
    qualities.demographic_segments = demographicSegments();
  }

  function initializeScenario(qualities) {
    window.partySystem.initializePartyState(qualities);
    initializeDemographics(qualities);
    var currentYear = Number(qualities.year) || 2017;
    var currentMonth = Number(qualities.month) || 1;
    var electionYear = currentYear + (currentMonth > 9 ? 1 : 0);
    qualities.next_election_year = electionYear;
    qualities.next_election_month = 9;
    qualities.next_election_time = (Number(qualities.time) || 0) +
      (electionYear - currentYear) * 12 + (9 - currentMonth);
    qualities.election_records = qualities.election_records || [];
    qualities.n_elections = Number(qualities.n_elections) || 0;
    if (!isFinite(Number(qualities.polling_start_year))) {
      qualities.polling_start_year = currentYear <= 2017 ? 2017 : 2020;
    }
    ensureCorePollingState(qualities);
  }

  function ensureCorePollingState(qualities) {
    ["european_integration_trust", "foreign_policy_salience", "european_issue_salience"].forEach(function (key) {
      delete qualities[key];
    });
    var defaults = {
      government_trust: 60,
      government_approval: 50,
      political_polarization: 25
    };
    Object.keys(defaults).forEach(function (key) {
      var value = Number(qualities[key]);
      if (!isFinite(value)) value = defaults[key];
      qualities[key] = Math.max(0, Math.min(100, value));
    });
    if (!qualities.polling_baseline) {
      qualities.polling_baseline = {
        growth: Number(qualities.economic_growth) || 0,
        inflation: Number(qualities.inflation) || 0,
        unemployment: Number(qualities.unemployed) || 0,
        governmentTrust: qualities.government_trust,
        governmentApproval: qualities.government_approval,
        polarization: qualities.political_polarization
      };
    }
    if (!isFinite(Number(qualities.polling_baseline.governmentApproval))) {
      qualities.polling_baseline.governmentApproval = qualities.government_approval;
    }
    delete qualities.polling_baseline.europeanTrust;
    delete qualities.polling_baseline.foreignPolicy;
    delete qualities.polling_baseline.europeanSalience;
    return qualities.polling_baseline;
  }

  function applyCorePollingEffects(shares, qualities, ids) {
    var baseline = ensureCorePollingState(qualities);
    var government = Array.isArray(qualities.government_parties) ? qualities.government_parties : [];
    var radioStrength = Math.max(0, Math.min(9, Number(qualities.radio) || 0));
    var discourseScale = 1 / (1 + radioStrength * 0.12);
    var changes = {
      growth: (Number(qualities.economic_growth) || 0) - baseline.growth,
      inflation: (Number(qualities.inflation) || 0) - baseline.inflation,
      unemployment: (Number(qualities.unemployed) || 0) - baseline.unemployment,
      governmentTrust: (qualities.government_trust - baseline.governmentTrust),
      governmentApproval: (Number(qualities.government_approval) || 50) - baseline.governmentApproval,
      economicApproval: Number(qualities.economic_approval) || 0,
      polarization: (qualities.political_polarization - baseline.polarization) / 10
    };
    ids.forEach(function (id) {
      var party = window.partySystem.get(id) || {};
      var sensitivity = party.pollingSensitivity || {};
      var incumbent = government.indexOf(id) !== -1 ||
        (id === "ucd" && (government.indexOf("cdu") !== -1 || government.indexOf("csu") !== -1));
      var economicDirection = incumbent ? 1 : -1;
      var economicPollingMultiplier = ECONOMIC_POLLING_MULTIPLIER * (incumbent ? 1 : 1.25);
      var change = 0;
      change += changes.growth * Math.abs(Number(sensitivity.growth) || 0) * economicDirection * economicPollingMultiplier;
      change -= changes.inflation * Math.abs(Number(sensitivity.inflation) || 0) * economicDirection * economicPollingMultiplier;
      change -= changes.unemployment * Math.abs(Number(sensitivity.unemployment) || 0) * economicDirection * economicPollingMultiplier;
      change += changes.governmentTrust * (Number(sensitivity.governmentTrust) || 0) * (incumbent ? 1 : -1);
      change += discourseScale * changes.polarization * (Number(sensitivity.polarization) || 0);
      change += changes.governmentApproval * (incumbent ? 0.04 : -0.04);
      change *= 0.5;
      shares[id] = Math.max(0, (Number(shares[id]) || 0) + change);
    });
    var total = ids.reduce(function (sum, id) { return sum + (Number(shares[id]) || 0); }, 0) || 1;
    ids.forEach(function (id) { shares[id] = 100 * (Number(shares[id]) || 0) / total; });
    return shares;
  }

  function applyLowTrustGovernmentPenalty(shares, qualities, ids) {
    var accumulated = qualities.government_polling_decay || {};
    ids.forEach(function (id) {
      var penalty = Math.max(0, Number(accumulated[String(id).toLowerCase()]) || 0);
      if (penalty) shares[id] = Math.max(0, (Number(shares[id]) || 0) - penalty);
    });
    var total = ids.reduce(function (sum, id) { return sum + (Number(shares[id]) || 0); }, 0) || 1;
    ids.forEach(function (id) { shares[id] = 100 * (Number(shares[id]) || 0) / total; });
    return shares;
  }

  function voteShares(qualities, options) {
    options = options || {};
    ensureCorePollingState(qualities);
    var partySystem = window.partySystem;
    var pollingProfile = pollingProfileFor(qualities);
    var ids = Array.isArray(qualities.parties) ? qualities.parties.filter(function (id) { return !!partySystem.get(id); }) : partySystem.activeIds();
    initializeDemographics(qualities);
    var result = {};
    ids.forEach(function (id) { result[id] = 0; });
    var groupResults = {};
    qualities.demographic_groups.forEach(function (group) {
      groupResults[group] = {};
      ids.forEach(function (id) { groupResults[group][id] = 0; });
    });
    qualities.demographic_segments.forEach(function (segment) {
      var modifiers = {};
      ids.forEach(function (id) {
        modifiers[id] = ["national", segment.region, segment.settlement, segment.age].reduce(function (sum, group) {
          return sum + (Number(qualities[group + "_" + id]) || 0);
        }, 0);
      });
      var raw = {};
      var rawTotal = ids.reduce(function (sum, id) {
        var baseline = Number(pollingProfile.shares[id]) || 0;
        var profileId = id === "ucd" || id === "cdu" || id === "csu" ? "union" : id;
        var profileScale = 1;
        if (profileId === "union" && id !== "ucd") {
          var unionBaseline = (Number(pollingProfile.shares.cdu) || 0) + (Number(pollingProfile.shares.csu) || 0);
          profileScale = unionBaseline > 0 ? (Number(pollingProfile.shares[id]) || 0) / unionBaseline : 0;
        }
        var profileAxes = [pollingProfile.region, pollingProfile.settlement, pollingProfile.age];
        var profileAdjustment = profileAxes.reduce(function (adjustment, profiles, axisIndex) {
          var profile = profiles[axisIndex === 0 ? segment.region : axisIndex === 1 ? segment.settlement : segment.age];
          if (!profile || !isFinite(Number(profile[profileId]))) return adjustment;
          var profileValue = Number(profile[profileId]) * profileScale;
          var reference = profileId === "union" ? baseline : (Number(pollingProfile.shares[profileId]) || baseline);
          return adjustment + profileValue - reference;
        }, 0);
        raw[id] = Math.max(0, baseline + profileAdjustment + modifiers[id]);
        return sum + raw[id];
      }, 0) || 1;
      ids.forEach(function (id) {
        var share = 100 * raw[id] / rawTotal;
        result[id] += segment.weight * share;
        groupResults[segment.region][id] += segment.weight / (REGION_WEIGHTS[segment.region] / 100) * share;
        groupResults[segment.settlement][id] += segment.weight / (SETTLEMENT_WEIGHTS[segment.settlement] / 100) * share;
        groupResults[segment.age][id] += segment.weight / (AGE_WEIGHTS[segment.age] / AGE_TOTAL) * share;
      });
    });
    var demographicGroupShares = {};
    qualities.demographic_groups.forEach(function (group) {
      var total = ids.reduce(function (sum, id) { return sum + groupResults[group][id]; }, 0) || 1;
      demographicGroupShares[group] = {};
      ids.forEach(function (id) {
        var groupShare = 100 * groupResults[group][id] / total;
        demographicGroupShares[group][id] = groupShare;
      });
    });
    var demographicBaseOverall = Object.assign({}, result);
    var pollingBonuses = qualities.polling_bonuses || {};
    // Keep saved bonus values intact, but apply only half of their stored effect.
    var bonusTotal = ids.reduce(function (sum, id) {
      return sum + Math.max(0, Number(pollingBonuses[id]) || 0) * 0.5;
    }, 0);
    var donorTotal = ids.reduce(function (sum, id) {
      // Relation gains are funded by other parties' support. Protect SPD from
      // being treated as a donor when another party receives a polling bonus.
      return sum + (id === "spd" || Math.max(0, Number(pollingBonuses[id]) || 0) ? 0 : result[id]);
    }, 0);
    if (bonusTotal && donorTotal) {
      ids.forEach(function (id) {
        var bonus = Math.max(0, Number(pollingBonuses[id]) || 0) * 0.5;
        if (bonus) {
          result[id] += bonus;
        } else if (id !== "spd") {
          result[id] = Math.max(0, result[id] - bonusTotal * result[id] / donorTotal);
        }
      });
    }
    // Event choices change the target poll; the final result eases toward it
    // with the same monthly transition used for all polling influences.
    var eventPolling = qualities.event_polling_adjustments || {};
    var eventPollingNet = ids.reduce(function (sum, id) {
      return sum + (Number(eventPolling[id]) || 0);
    }, 0);
    if (Math.abs(eventPollingNet) < 0.000001) {
      ids.forEach(function (id) {
        result[id] = Math.max(0, (Number(result[id]) || 0) + (Number(eventPolling[id]) || 0) * 0.5);
      });
    } else ids.forEach(function (id) {
      var adjustment = (Number(eventPolling[id]) || 0) * 0.5;
      if (!adjustment) return;
      var others = ids.filter(function (other) { return other !== id; });
      var pool = others.reduce(function (sum, other) { return sum + Math.max(0, result[other] || 0); }, 0);
      if (adjustment > 0 && pool > 0) {
        var gain = Math.min(adjustment, pool);
        others.forEach(function (other) { result[other] -= gain * Math.max(0, result[other] || 0) / pool; });
        result[id] += gain;
      } else if (adjustment < 0 && result[id] > 0) {
        var loss = Math.min(-adjustment, result[id]);
        result[id] -= loss;
        if (pool > 0) others.forEach(function (other) { result[other] += loss * Math.max(0, result[other] || 0) / pool; });
      }
    });
    var factionTransfers = qualities.faction_polling_transfers || {};
    var factionTransferNet = ids.reduce(function(sum, id) { return sum + (Number(factionTransfers[id]) || 0); }, 0);
    if (Math.abs(factionTransferNet) < 0.000001) {
      var cappedTransfers = {};
      ids.forEach(function(id) {
        var amount = Number(factionTransfers[id]) || 0;
        cappedTransfers[id] = amount < 0 ? -Math.min(-amount, Math.max(0, Number(result[id]) || 0)) : amount;
      });
      var cappedNet = ids.reduce(function(sum, id) { return sum + cappedTransfers[id]; }, 0);
      if (Math.abs(cappedNet) < 0.000001) ids.forEach(function(id) {
        result[id] = Math.max(0, (Number(result[id]) || 0) + cappedTransfers[id]);
      });
    }
    if (!qualities.historical_mode) applyCorePollingEffects(result, qualities, ids);
    if (!qualities.historical_mode) applyLowTrustGovernmentPenalty(result, qualities, ids);
    // The Our Enemies campaign is intended to win over voters from the
    // parties it targets. Shift a modest share from each targeted party to SPD.
    var targets = Array.isArray(qualities.enemy_targets) ? qualities.enemy_targets : [];
    var spdTransfer = 0;
    targets.forEach(function (id) {
      if (id !== "spd" && ids.indexOf(id) !== -1 && result[id] > 0) {
        var transfer = Math.min(0.75, result[id]);
        result[id] -= transfer;
        spdTransfer += transfer;
      }
    });
    if (ids.indexOf("spd") !== -1) result.spd += spdTransfer;
    if (!options.excludeJiggle) applyMonthlyPollingJiggle(result, qualities, ids);
    if (!options.excludeStreet) applyStreetEffects(result, qualities, ids);
    var finalShares = applyGuaranteedPollingShare(result, qualities, ids, "bsw");
    finalShares = smoothPollingShares(finalShares, qualities, ids);
    var nationalPollingShift = {};
    ids.forEach(function (id) {
      nationalPollingShift[id] = (Number(finalShares[id]) || 0) - (Number(demographicBaseOverall[id]) || 0);
    });

    // Apply national polling effects to every demographic group as a common
    // swing, preserving the relative gaps created by region, settlement, and
    // age modifiers. This keeps every displayed axis in sync with the national
    // result while targeted campaign effects remain concentrated in their group.
    var shiftScale = 1;
    qualities.demographic_groups.forEach(function (group) {
      ids.forEach(function (id) {
        var shift = nationalPollingShift[id];
        var base = demographicGroupShares[group][id];
        if (shift < 0 && base >= 0) shiftScale = Math.min(shiftScale, base / -shift);
      });
    });
    shiftScale = Math.max(0, Math.min(1, shiftScale));
    qualities.demographic_groups.forEach(function (group) {
      var adjustedTotal = 0;
      ids.forEach(function (id) {
        var adjusted = Math.max(0, demographicGroupShares[group][id] + nationalPollingShift[id] * shiftScale);
        demographicGroupShares[group][id] = adjusted;
        adjustedTotal += adjusted;
      });
      adjustedTotal = adjustedTotal || 1;
      ids.forEach(function (id) {
        var groupShare = demographicGroupShares[group][id] * 100 / adjustedTotal;
        demographicGroupShares[group][id] = groupShare;
        qualities[group + "_" + id + "_display"] = Math.round(groupShare);
      });
    });
    qualities.demographic_group_shares = demographicGroupShares;

    // The regional groups are a complete partition of the electorate; derive
    // the national topline from their adjusted values to keep the figures tied.
    ids.forEach(function (id) { finalShares[id] = 0; });
    Object.keys(REGION_WEIGHTS).forEach(function (region) {
      ids.forEach(function (id) {
        finalShares[id] += REGION_WEIGHTS[region] / 100 * demographicGroupShares[region][id];
      });
    });
    return finalShares;
  }

  function smoothPollingShares(targetShares, qualities, ids) {
    var month = (Number(qualities.year) || 2017) * 12 + (Number(qualities.month) || 1);
    var state = qualities.polling_transition || (qualities.polling_transition = { month: month, target: {}, displayed: {}, remaining: {}, monthsLeft: {} });
    if (state.month == null) state.month = month;
    if (!state.initialized) {
      ids.forEach(function (id) {
        state.displayed[id] = Number(targetShares[id]) || 0;
        state.target[id] = Number(targetShares[id]) || 0;
      });
      state.month = month;
      state.initialized = true;
    }
    if (Number(state.month) !== month) {
      ids.forEach(function (id) {
        var target = Number(targetShares[id]) || 0;
        if (state.displayed[id] == null) {
          state.displayed[id] = target;
          state.target[id] = target;
          return;
        }
        if (Math.abs(target - (Number(state.target[id]) || 0)) > 0.000001) {
          state.target[id] = target;
          state.remaining[id] = target - (Number(state.displayed[id]) || 0);
          state.monthsLeft[id] = 3 + Math.floor(Math.random() * 3);
        }
        var left = Number(state.monthsLeft[id]) || 0;
        var remaining = Number(state.remaining[id]) || 0;
        if (left > 0 && Math.abs(remaining) > 0.000001) {
          var step = remaining / left;
          state.displayed[id] = (Number(state.displayed[id]) || 0) + step;
          state.remaining[id] = remaining - step;
          state.monthsLeft[id] = left - 1;
        }
      });
      state.month = month;
    }
    var displayedTotal = ids.reduce(function (sum, id) { return sum + (Number(state.displayed[id]) || 0); }, 0) || 1;
    var smoothed = {};
    ids.forEach(function (id) { smoothed[id] = 100 * (Number(state.displayed[id]) || 0) / displayedTotal; });
    return smoothed;
  }

  // Store full rolls for stable saves, then apply half the 0.5 to 2.5 point noise.
  function applyMonthlyPollingJiggle(shares, qualities, ids) {
    var monthIndex = (Number(qualities.year) || 2017) * 12 + ((Number(qualities.month) || 1) - 1);
    if (Number(qualities.polling_jiggle_month) !== monthIndex) {
      var jiggle = {};
      var eligibleDonors = ids.filter(function(id) { return (Number(shares[id]) || 0) >= 2.5; });
      if (ids.length > 1 && eligibleDonors.length && Math.random() < 0.5) {
        var donor = eligibleDonors[Math.floor(Math.random() * eligibleDonors.length)];
        var donorIndex = ids.indexOf(donor);
        var receiverIndex = Math.floor(Math.random() * (ids.length - 1));
        if (receiverIndex >= donorIndex) receiverIndex++;
        var receiver = ids[receiverIndex];
        var amount = 0.5 + Math.random() * 2;
        if (amount > 0) {
          jiggle[donor] = -amount;
          jiggle[receiver] = amount;
        }
      }
      qualities.polling_jiggle = jiggle;
      qualities.polling_jiggle_month = monthIndex;
    }
    var changes = qualities.polling_jiggle || {};
    ids.forEach(function (id) {
      shares[id] = Math.max(0, (Number(shares[id]) || 0) + (Number(changes[id]) || 0) * 0.5);
    });
  }

  function applyStreetEffects(shares, qualities, ids) {
    if (qualities.historical_mode) return shares;
    ensureStreetState(qualities);
    var swing = Math.max(-2, Math.min(2, (qualities.grassroots_mobilization - qualities.right_wing_agitation) / 25));
    var backlash = Math.max(0, qualities.left_wing_militancy - 35) * 0.025;
    var leftPenalty = Math.max(0, -qualities.verfassungsschutz_focus) * 0.005;
    var rightPenalty = Math.max(0, qualities.verfassungsschutz_focus) * 0.005;
    if (ids.indexOf("spd") !== -1) shares.spd = Math.max(0, (shares.spd || 0) + swing - backlash - leftPenalty);
    if (ids.indexOf("afd") !== -1) shares.afd = Math.max(0, (shares.afd || 0) - swing * 0.5 - rightPenalty);
    var total = ids.reduce(function (sum, id) { return sum + (shares[id] || 0); }, 0) || 1;
    ids.forEach(function (id) { shares[id] = 100 * (shares[id] || 0) / total; });
    return shares;
  }

  function ensureStreetState(qualities) {
    var defaults = { right_wing_agitation: 45, grassroots_mobilization: 45, left_wing_militancy: 10, verfassungsschutz_focus: 0 };
    Object.keys(defaults).forEach(function (key) {
      var value = Number(qualities[key]);
      if (!isFinite(value)) value = defaults[key];
      qualities[key] = key === "verfassungsschutz_focus" ? Math.max(-100, Math.min(100, value)) : Math.max(0, Math.min(100, value));
    });
    return qualities;
  }

  function rightWingAgitationTarget(qualities) {
    ensureStreetState(qualities);
    var afdPolling = Number(voteShares(qualities, { excludeJiggle: true, excludeStreet: true }).afd) || 0;
    var polarization = Math.max(0, Math.min(100, Number(qualities.political_polarization) || 25));
    return Math.max(0, Math.min(100, afdPolling * 1.8 + polarization * 0.65));
  }

  function updateRightWingAgitation(qualities) {
    if (!qualities || qualities.historical_mode) return;
    ensureStreetState(qualities);
    var monthTime = Number(qualities.time) || 0;
    if (Number(qualities.right_wing_agitation_updated_time) === monthTime) return;
    var target = rightWingAgitationTarget(qualities);
    var current = Number(qualities.right_wing_agitation) || 0;
    qualities.right_wing_agitation = Math.max(0, Math.min(100, current + Math.max(-4, Math.min(4, (target - current) * 0.25))));
    qualities.right_wing_agitation_updated_time = monthTime;
  }

  function pollingEntries(qualities, shares) {
    var partySystem = window.partySystem;
    var ids = Array.isArray(qualities.parties) ? qualities.parties.filter(function (id) { return !!partySystem.get(id); }) : partySystem.activeIds();
    var unified = !!qualities.union_unified || ids.indexOf("ucd") !== -1;
    var alliance = qualities.union_alliance_active !== 0 && ids.indexOf("cdu") !== -1 && ids.indexOf("csu") !== -1;
    var used = {};
    var entries = [];
    if (unified) {
      entries.push({ id: "ucd", label: "UCD", share: ids.indexOf("ucd") !== -1 ? (shares.ucd || 0) : (shares.cdu || 0) + (shares.csu || 0) });
      used.ucd = used.cdu = used.csu = true;
    } else if (alliance) {
      entries.push({ id: "cdu", label: "CDU + CSU", share: (shares.cdu || 0) + (shares.csu || 0) });
      used.cdu = used.csu = true;
    }
    ids.forEach(function (id) {
      if (!used[id]) entries.push({ id: id, label: id === "other" ? "Other (smaller parties)" : partySystem.name(id), share: shares[id] || 0 });
    });
    var order = { die_linke: 10, bsw: 15, spd: 20, greens: 30, fdp: 35, cdu: 40, csu: 40, ucd: 40, afd: 60, other: 70 };
    return entries.sort(function (a, b) { return (order[a.id] || 45) - (order[b.id] || 45); });
  }

  function renderPolls(qualities) {
    var partySystem = window.partySystem;
    var rawShares = voteShares(qualities);
    var entries = pollingEntries(qualities, rawShares);
    var shares = {};
    entries.forEach(function (entry) { shares[entry.id] = entry.share; });
    var history = recordPollingHistory(qualities, rawShares);
    var result = allocateSeats(shares, DEFAULT_SEATS, THRESHOLD);
    var chart = window.modernParliament.renderProjection(entries, THRESHOLD, partySystem.parties);
    var historyChart = renderPollingHistory(history, entries, partySystem);
    var sorted = entries.slice().sort(function (a, b) { return b.share - a.share; });
    function escape(value) { return String(value).replace(/[&<>"']/g, function (c) { return ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", "\"":"&quot;", "'":"&#39;" })[c]; }); }
    var rows = sorted.map(function (entry) {
      var status = entry.id === "other" ? "Aggregate only; not allocated as a party" : entry.share < THRESHOLD ? "Below 5% threshold" : (result.seats[entry.id] || 0) + " projected seats";
      var party = partySystem.get(entry.id) || { color: "#777" };
      var trendKey = entry.id === "cdu" && entry.label === "CDU + CSU" ? "union" : entry.id;
      if (trendKey === "ucd" && qualities.polling_trends && !qualities.polling_trends.ucd) trendKey = "union";
      var trend = qualities.polling_trends && qualities.polling_trends[trendKey];
      var arrow = partySystem.renderTrendArrow(trend ? trend.direction : "same");
      return '<li class="party-row"><div class="party-row-heading">' + partySystem.renderName(entry.id, entry.label) + '<span class="party-percent">' + entry.share.toFixed(1) + '% ' + arrow + '</span></div><div class="party-meter"><span style="width:' + entry.share.toFixed(2) + '%;--party-color:' + escape(party.color) + '"></span></div><div class="poll-seat-status">' + escape(status) + '</div></li>';
    }).join("");
    var governmentParties = Array.isArray(qualities.government_parties) ? qualities.government_parties : [];
    var governmentShare = governmentParties.reduce(function (sum, id) {
      if (id === "ucd") return sum + (Number(rawShares.ucd) || (Number(rawShares.cdu) || 0) + (Number(rawShares.csu) || 0));
      return sum + (Number(rawShares[id]) || 0);
    }, 0);
    var approval = governmentParties.length ? governmentShare.toFixed(1) + '%' : '—';
    var publicTrust = Math.round(Number(qualities.government_trust) || 0);
    var axes = [
      { id: "region", label: "West / East", groups: [{ id: "west", label: "West Germany", weight: REGION_WEIGHTS.west }, { id: "east", label: "East Germany", weight: REGION_WEIGHTS.east }] },
      { id: "settlement", label: "Urban / Rural", groups: [{ id: "urban", label: "Urban", weight: SETTLEMENT_WEIGHTS.urban }, { id: "rural", label: "Rural", weight: SETTLEMENT_WEIGHTS.rural }] },
      { id: "age", label: "Age", groups: Object.keys(AGE_WEIGHTS).map(function (id) { return { id: id, label: id === "age_80_plus" ? "80+" : id.replace("age_", "").replace("_", "–"), weight: AGE_WEIGHTS[id] / AGE_TOTAL * 100 }; }) }
    ];
    function groupEntries(groupId) {
      return pollingEntries(qualities, qualities.demographic_group_shares[groupId] || {});
    }
    function groupDetail(group) {
      var partyRows = groupEntries(group.id).map(function (entry) {
        var party = partySystem.get(entry.id) || { color: "#777777" };
        var share = Math.max(0, Number(entry.share) || 0);
        return '<li class="demographic-party-row"><div class="demographic-party-heading">' + partySystem.renderName(entry.id, entry.label) + '<strong>' + share.toFixed(1) + '%</strong></div><div class="demographic-party-meter"><span style="width:' + share.toFixed(2) + '%;--party-color:' + escape(party.color) + '"></span></div></li>';
      }).join("");
      return '<section class="demographic-voter-group"><h4>' + escape(group.label) + '<span>' + group.weight.toFixed(1) + '% of electorate</span></h4><ul class="demographic-party-list">' + partyRows + '</ul></section>';
    }
    var regionAxis = axes[0];
    var regionRows = regionAxis.groups.map(groupDetail).join("");
    var regionPanel = '<p class="demographic-data-note">2017 second-vote profile</p><div class="demographic-region-results">' + regionRows + '</div>';

    var urbanEntries = groupEntries("urban");
    var ruralEntries = groupEntries("rural");
    var mirrorMax = 40;
    var mirroredRows = urbanEntries.map(function (entry) {
      var party = partySystem.get(entry.id) || { color: "#777777" };
      var urbanShare = Math.max(0, Number(entry.share) || 0);
      var ruralEntry = ruralEntries.filter(function (item) { return item.id === entry.id; })[0];
      var ruralShare = Math.max(0, Number(ruralEntry && ruralEntry.share) || 0);
      var urbanWidth = Math.min(100, urbanShare / mirrorMax * 100);
      var ruralWidth = Math.min(100, ruralShare / mirrorMax * 100);
      return '<div class="demographic-mirror-row"><div class="demographic-mirror-party">' + partySystem.renderName(entry.id, entry.label) + '</div><div class="demographic-mirror-side urban-side"><strong>' + urbanShare.toFixed(1) + '%</strong><span class="demographic-mirror-bar" style="width:' + urbanWidth.toFixed(2) + '%;--party-color:' + escape(party.color) + '"></span></div><div class="demographic-mirror-side rural-side"><span class="demographic-mirror-bar" style="width:' + ruralWidth.toFixed(2) + '%;--party-color:' + escape(party.color) + '"></span><strong>' + ruralShare.toFixed(1) + '%</strong></div></div>';
    }).join("");
    var settlementPanel = '<p class="demographic-data-note">Estimated 2017 profile</p><div class="demographic-mirror-legend"><span></span><span>Urban · 82%</span><span>Rural · 18%</span></div><div class="demographic-mirrored-chart">' + mirroredRows + '</div>';

    function heatColor(value) {
      if (value < 5) return "#D9534F";
      if (value < 10) return "#E98B83";
      if (value < 15) return "#F2B66D";
      if (value < 20) return "#F5DF75";
      if (value < 25) return "#A9C99B";
      if (value < 30) return "#65A875";
      return "#287347";
    }
    var ageEntries = groupEntries("age_16_19");
    var heatLabels = { die_linke: "Linke", greens: "Grn", spd: "SPD", fdp: "FDP", cdu: "CDU", csu: "CSU", ucd: "UCD", afd: "AfD", bsw: "BSW", other: "Other" };
    var heatHeader = ageEntries.map(function (entry) {
      var label = entry.label === "CDU + CSU" ? "Union" : (heatLabels[entry.id] || entry.label);
      var party = partySystem.get(entry.id) || { color: "#777777" };
      return '<th scope="col" title="' + escape(entry.label) + '"><span class="party-name" data-party-id="' + escape(entry.id) + '" style="--party-color:' + escape(party.color) + '">' + escape(label) + '</span></th>';
    }).join("");
    var heatRows = axes[2].groups.map(function (age) {
      var ageEntriesForRow = groupEntries(age.id);
      var cells = ageEntriesForRow.map(function (entry) {
        var share = Math.max(0, Number(entry.share) || 0);
        var color = heatColor(share);
        var textColor = share >= 30 ? "#ffffff" : "#111827";
        return '<td style="background:' + color + ';color:' + textColor + '" title="' + escape(age.label + ": " + entry.label + " " + share.toFixed(1) + "%") + '">' + share.toFixed(1) + '%</td>';
      }).join("");
      return '<tr><th scope="row">' + escape(age.label) + ' <small>' + age.weight.toFixed(1) + '%</small></th>' + cells + '</tr>';
    }).join("");
    var heatmapLegend = '<div class="demographic-heat-legend"><span>Low support</span><i class="demographic-heat-gradient"></i><span>High support</span></div>';
    var agePanel = '<p class="demographic-data-note">2017 second-vote profile; 16–19 and 80+ use the supplied proxies</p><div class="demographic-heatmap-wrap"><table class="demographic-heatmap"><thead><tr><th scope="col">Age</th>' + heatHeader + '</tr></thead><tbody>' + heatRows + '</tbody></table></div>' + heatmapLegend;
    var panelData = [regionPanel, settlementPanel, agePanel];
    var axisButtons = axes.map(function (axis, index) {
      return '<button type="button" class="poll-demographic-tab' + (index ? '' : ' active') + '" role="tab" aria-selected="' + (!index) + '" tabindex="' + (index ? '-1' : '0') + '" aria-controls="poll-axis-' + axis.id + '" data-polling-axis="' + axis.id + '">' + axis.label + '</button>';
    }).join("");
    var demographicPanels = axes.map(function (axis, index) {
      return '<div class="poll-demographic-axis" role="tabpanel" id="poll-axis-' + axis.id + '" data-polling-axis-panel="' + axis.id + '" aria-hidden="' + Boolean(index) + '"' + (index ? ' hidden' : '') + '>' + panelData[index] + '</div>';
    }).join("");
    var demographicSection = '<details class="polls-collapsible poll-demographics"><summary>Polling by demographic axis</summary><div class="poll-demographic-tabs" role="tablist" aria-label="Choose demographic axis">' + axisButtons + '</div><div class="poll-demographic-panels">' + demographicPanels + '</div></details>';
    var resultsSection = '<details class="polls-collapsible"><summary>Projected election results</summary><ul class="party-list">' + rows + '</ul></details>';
    var historySection = '<details class="polls-collapsible"><summary>Polling over the last 12 months</summary>' + historyChart + '</details>';
    var governmentSection = '<details class="polls-collapsible"><summary>Government metrics</summary><p class="government-approval"><strong>Government approval:</strong> ' + approval + '</p><p class="public-trust"><strong>Public trust:</strong> ' + publicTrust + ' / 100</p></details>';
    return '<section class="party-panel polls-panel"><h3>Projected vote shares</h3><p>Parties below 5% are excluded from seat allocation.</p>' + chart + resultsSection + historySection + governmentSection + demographicSection + '</section>';
  }

  function recordPollingHistory(qualities, knownShares) {
    var shares = knownShares || voteShares(qualities);
    var monthIndex = (Number(qualities.year) || 2017) * 12 + ((Number(qualities.month) || 1) - 1);
    recordPollingTrends(qualities, shares, monthIndex);
    if (qualities.polling_history_version !== 2) {
      qualities.polling_history = [];
      qualities.polling_history_version = 2;
      delete qualities.polling_pending;
    }
    var history = Array.isArray(qualities.polling_history) ? qualities.polling_history : (qualities.polling_history = []);
    var pending = qualities.polling_pending;
    if (pending && pending.month < monthIndex) {
      var last = history.length && history[history.length - 1];
      if (!last || last.month < pending.month) {
        history.push({ month: pending.month, shares: Object.assign({}, shares) });
      }
    }
    qualities.polling_pending = { month: monthIndex, shares: Object.assign({}, shares) };
    history = history.filter(function (item) { return item.month >= monthIndex - 12 && item.month < monthIndex; });
    qualities.polling_history = history;
    return history;
  }

  function recordPollingTrends(qualities, shares, monthIndex) {
    var current = Object.assign({}, shares);
    if (current.cdu !== undefined || current.csu !== undefined) {
      current.union = (Number(current.cdu) || 0) + (Number(current.csu) || 0);
    }
    var trends = qualities.polling_trends || (qualities.polling_trends = {});
    var previous = qualities.polling_trend_previous;
    if (!previous) {
      Object.keys(current).forEach(function (id) { trends[id] = { direction: "same" }; });
      qualities.polling_trend_previous = { month: monthIndex, shares: current };
      return trends;
    }
    Object.keys(current).forEach(function (id) {
      if (previous.shares[id] === undefined) {
        if (!trends[id]) trends[id] = { direction: "same" };
        return;
      }
      // Arrows follow the displayed poll value, including changes during the
      // current month. Ignore sub-tenth noise that does not change the UI.
      var currentDisplay = Math.round((Number(current[id]) || 0) * 10);
      var previousDisplay = Math.round((Number(previous.shares[id]) || 0) * 10);
      if (currentDisplay > previousDisplay) trends[id] = { direction: "up" };
      else if (currentDisplay < previousDisplay) trends[id] = { direction: "down" };
    });
    // Keep each direction visible until that party's displayed share changes
    // again, including when the poll screen is reopened without a new change.
    qualities.polling_trend_previous = { month: monthIndex, shares: current };
    return trends;
  }

  function renderPollingHistory(history, entries, partySystem) {
    var width = 640, height = 300, left = 44, right = 12, top = 14, bottom = 34;
    var plotWidth = width - left - right, plotHeight = height - top - bottom;
    var parties = entries.filter(function (entry) { return entry.id !== "other"; });
    function shareForPoint(point, party) {
      var values = point.shares || {};
      if (party.id === "cdu" && party.label === "CDU + CSU") return (Number(values.cdu) || 0) + (Number(values.csu) || 0);
      if (party.id === "ucd") return Number(values.ucd) || ((Number(values.cdu) || 0) + (Number(values.csu) || 0));
      return Number(values[party.id]) || 0;
    }
    var maxShare = Math.max(20, Math.ceil(Math.max.apply(null, history.reduce(function (values, point) {
      return values.concat(parties.map(function (party) { return shareForPoint(point, party); }));
    }, [0])) / 10) * 10);
    function x(index) { return left + (history.length < 2 ? plotWidth / 2 : plotWidth * index / (history.length - 1)); }
    function y(value) { return top + plotHeight * (1 - value / maxShare); }
    function escape(value) { return String(value).replace(/[&<>"']/g, function (c) { return ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", "\"":"&quot;", "'":"&#39;" })[c]; }); }
    var grid = [];
    for (var tick = 0; tick <= maxShare; tick += 10) {
      grid.push('<line x1="' + left + '" x2="' + (width - right) + '" y1="' + y(tick) + '" y2="' + y(tick) + '" class="poll-history-grid"/><text x="' + (left - 7) + '" y="' + (y(tick) + 4) + '" text-anchor="end" class="poll-history-axis">' + tick + '%</text>');
    }
    var lines = parties.map(function (party) {
      var points = history.map(function (item, index) { return [x(index), y(shareForPoint(item, party))]; });
      var path = points.length ? 'M ' + points[0][0] + ' ' + points[0][1] : '';
      for (var i = 1; i < points.length; i++) {
        var mid = (points[i - 1][0] + points[i][0]) / 2;
        path += ' C ' + mid + ' ' + points[i - 1][1] + ', ' + mid + ' ' + points[i][1] + ', ' + points[i][0] + ' ' + points[i][1];
      }
      var color = (partySystem.get(party.id) || {}).color || '#777';
      return '<path d="' + path + '" fill="none" stroke="' + escape(color) + '" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><title>' + escape(party.label) + '</title></path>';
    }).join('');
    var labels = history.map(function (item, index) {
      var month = item.month % 12;
      var year = Math.floor(item.month / 12);
      return '<text x="' + x(index) + '" y="' + (height - 8) + '" text-anchor="middle" class="poll-history-axis">' + ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][month] + ' ' + year + '</text>';
    }).join('');
    var legend = parties.map(function (party) {
      var color = (partySystem.get(party.id) || {}).color || '#777';
      return '<span class="poll-history-legend-item"><i style="background:' + escape(color) + '"></i>' + escape(party.label) + '</span>';
    }).join('');
    return '<div class="poll-history-wrap"><svg class="poll-history-chart" viewBox="0 0 ' + width + ' ' + height + '" role="img" aria-label="Party polling over the last 12 months">' + grid.join('') + lines + labels + '</svg><div class="poll-history-legend">' + legend + '</div></div>';
  }

  function allocateSeats(shares, seatTotal, threshold) {
    seatTotal = Math.max(1, Math.floor(Number(seatTotal) || DEFAULT_SEATS));
    threshold = threshold === undefined ? THRESHOLD : Math.max(0, Number(threshold) || 0);
    var ids = Object.keys(shares).filter(function (id) { return id !== "other"; });
    var eligible = ids.filter(function (id) {
      return id !== "other" && (Number(shares[id]) || 0) >= threshold;
    }).map(function (id) { return { id: id, share: Number(shares[id]) || 0 }; });
    var total = eligible.reduce(function (sum, item) { return sum + item.share; }, 0);
    var seats = {};
    var remainders = [];
    var assigned = 0;
    if (total > 0) {
      eligible.forEach(function (item) {
        var exact = item.share / total * seatTotal;
        seats[item.id] = Math.floor(exact);
        assigned += seats[item.id];
        remainders.push({ id: item.id, value: exact - seats[item.id] });
      });
      remainders.sort(function (a, b) { return b.value - a.value; });
      for (var i = 0; i < seatTotal - assigned; i++) seats[remainders[i].id]++;
    }
    return {
      shares: Object.assign({}, shares),
      seats: seats,
      eligible: eligible.map(function (item) { return item.id; }),
      excluded: ids.filter(function (id) { return id !== "other" && (Number(shares[id]) || 0) < threshold; }),
      seatTotal: seatTotal,
      threshold: threshold
    };
  }

  function calculate(qualities, options) {
    options = options || {};
    var shares = voteShares(qualities);
    var result = allocateSeats(shares, options.seatTotal, options.threshold);
    result.date = { year: Number(qualities.year) || 0, month: Number(qualities.month) || 0 };
    return result;
  }

  function scheduleNextElection(qualities, intervalYears, month) {
    intervalYears = Math.max(1, Math.floor(Number(intervalYears) || 4));
    month = Math.max(1, Math.min(12, Math.floor(Number(month) || 9)));
    qualities.next_election_year = (Number(qualities.year) || 0) + intervalYears;
    qualities.next_election_month = month;
    qualities.next_election_time = (Number(qualities.time) || 0) + intervalYears * 12;
  }

  function scheduleEarlyElection(qualities, monthsFromNow) {
    monthsFromNow = Math.max(1, Math.floor(Number(monthsFromNow) || 3));
    var now = Number(qualities.time) || 0;
    var targetTime = now + monthsFromNow;
    var existingTime = Number(qualities.next_election_time) || 0;
    if (!existingTime || existingTime <= now || existingTime > targetTime) {
      qualities.early_election_scheduled = 1;
      var monthIndex = (Number(qualities.year) || 0) * 12 + (Number(qualities.month) || 1) - 1 + monthsFromNow;
      qualities.next_election_time = targetTime;
      qualities.next_election_year = Math.floor(monthIndex / 12);
      qualities.next_election_month = (monthIndex % 12) + 1;
    }
    qualities.time_to_election = Math.max(0, Number(qualities.next_election_time) - now);
    return { time: qualities.next_election_time, year: qualities.next_election_year, month: qualities.next_election_month };
  }

  function installCaretaker(qualities) {
    var result = qualities.modern_election_result || calculate(qualities);
    var seats = Object.assign({}, result.seats || {});
    var ids = Object.keys(seats).filter(function (id) { return id !== "other" && Number(seats[id]) > 0; });
    var unionIds = ids.filter(function (id) { return id === "cdu" || id === "csu"; });
    var cdu = window.partySystem.get("cdu"), csu = window.partySystem.get("csu");
    var isUnion = unionIds.length > 1 && cdu && csu && cdu.parliamentaryGroup === csu.parliamentaryGroup;
    if (isUnion) {
      ids = ids.filter(function (id) { return id !== "csu"; });
      seats.cdu = (Number(seats.cdu) || 0) + (Number(seats.csu) || 0);
    }
    ids.sort(function (a, b) { return (Number(seats[b]) || 0) - (Number(seats[a]) || 0); });
    var leader = ids[0] || "spd";
    var party = window.partySystem.get(leader) || { name: leader };
    var unionCaretaker = leader === "cdu" && isUnion;
    var label = unionCaretaker ? "CDU/CSU" : party.name;
    [
      ["foreign_minister", "foreign_minister_party"], ["interior_minister", "interior_minister_party"],
      ["justice_minister", "justice_minister_party"], ["labor_minister", "labor_minister_party"],
      ["defense_minister", "defense_minister_party"], ["economic_minister", "economic_minister_party"],
      ["finance_minister", "finance_minister_party"], ["health_minister", "health_minister_party"],
      ["environment_minister", "environment_minister_party"], ["transport_minister", "transport_minister_party"],
      ["education_minister", "education_minister_party"]
    ].forEach(function (ministry) {
      qualities[ministry[0]] = label + " caretaker minister";
      qualities[ministry[1]] = leader;
    });
    var previousChancellorParty = String(qualities.chancellor_party || "").toLowerCase();
    qualities.caretaker_party = leader;
    qualities.caretaker_parties = unionCaretaker ? ["cdu", "csu"] : [leader];
    qualities.government_parties = qualities.caretaker_parties.slice();
    qualities.government_type = label + " caretaker government";
    qualities.chancellor_party = leader.toUpperCase();
    if (previousChancellorParty !== leader && !(unionCaretaker && previousChancellorParty === "cdu")) {
      qualities.chancellor = "Caretaker Chancellor";
    }
    qualities.spd_in_government = leader === "spd" ? 1 : 0;
    qualities.spd_caretaker = leader === "spd" ? 1 : 0;
    qualities.spd_toleration = 0;
    qualities.in_grand_coalition = 0;
    qualities.in_weimar_coalition = 0;
    qualities.in_popular_front = 0;
    qualities.in_left_front = 0;
    qualities.in_minority_government = 0;
    qualities.government_formation_pending = 0;
    qualities.government_active = 1;
    return { party: leader, label: label, seats: seats[leader] || 0 };
  }

  function guaranteePartyPollingShare(qualities, partyId, share, throughMonth) {
    share = Math.max(0, Math.min(100, Number(share) || 0));
    var parties = Array.isArray(qualities.parties) ? qualities.parties : (qualities.parties = window.partySystem.activeIds());
    if (parties.indexOf(partyId) === -1) parties.push(partyId);
    qualities[partyId + "_polling_guaranteed_share"] = share;
    qualities[partyId + "_polling_guaranteed_until"] = Number(throughMonth) || 0;
  }

  function applyGuaranteedPollingShare(shares, qualities, ids, partyId) {
    if (ids.indexOf(partyId) === -1) return shares;
    var monthIndex = (Number(qualities.year) || 2017) * 12 + ((Number(qualities.month) || 1) - 1);
    var until = Number(qualities[partyId + "_polling_guaranteed_until"]);
    var target = Number(qualities[partyId + "_polling_guaranteed_share"]);
    if (!isFinite(until) || monthIndex > until || !isFinite(target)) return shares;
    var otherTotal = ids.reduce(function(sum, id) { return sum + (id === partyId ? 0 : Math.max(0, Number(shares[id]) || 0)); }, 0);
    ids.forEach(function(id) {
      if (id !== partyId) shares[id] = otherTotal ? Math.max(0, Number(shares[id]) || 0) * (100 - target) / otherTotal : 0;
    });
    shares[partyId] = target;
    return shares;
  }

  function recordResult(qualities, result) {
    var outgoingGovernment = Array.isArray(qualities.government_parties) ? qualities.government_parties : [];
    if (Number(qualities.government_active) === 1 && !qualities.early_election_scheduled &&
        outgoingGovernment.indexOf('spd') !== -1 && outgoingGovernment.indexOf('die_linke') !== -1) {
      qualities.die_linke_successful_planned_government = 1;
    }
    qualities.early_election_scheduled = 0;
    var shares = result.shares || {};
    var record = {
      date: new Date((Number(qualities.year) || 0), (Number(qualities.month) || 1) - 1),
      seats: Object.assign({}, result.seats),
      eligible: result.eligible.slice(),
      threshold: result.threshold,
      seatTotal: result.seatTotal
    };
    Object.keys(shares).forEach(function (id) {
      record[id] = shares[id];
      qualities["old_" + id + "_r"] = qualities[id + "_r"];
      qualities[id + "_r"] = Math.round(shares[id]);
    });
    qualities.modern_election_result = result;
    qualities.modern_election_spd = (shares.spd || 0).toFixed(1);
    qualities.modern_election_union = ((shares.cdu || 0) + (shares.csu || 0)).toFixed(1);
    qualities.modern_election_afd = (shares.afd || 0).toFixed(1);
    qualities.election_records = qualities.election_records || [];
    qualities.election_records.push(record);
    qualities.n_elections = (Number(qualities.n_elections) || 0) + 1;
    qualities.government_formation_pending = 1;
    qualities.government_type = "Pending.";
    qualities.government_active = 0;
    scheduleNextElection(qualities, 4, 9);
    return record;
  }

  window.electionSystem = {
    defaultSeatTotal: DEFAULT_SEATS,
    threshold: THRESHOLD,
    startingShares: Object.assign({}, STARTING_SHARES),
    initializeScenario: initializeScenario,
    voteShares: voteShares,
    recordPollingHistory: recordPollingHistory,
    ensureStreetState: ensureStreetState,
    rightWingAgitationTarget: rightWingAgitationTarget,
    updateRightWingAgitation: updateRightWingAgitation,
    renderPolls: renderPolls,
    allocateSeats: allocateSeats,
    calculate: calculate,
    scheduleNextElection: scheduleNextElection,
    scheduleEarlyElection: scheduleEarlyElection,
    guaranteePartyPollingShare: guaranteePartyPollingShare,
    recordResult: recordResult,
    installCaretaker: installCaretaker
  };
}(window));
