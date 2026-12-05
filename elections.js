/* Hier entstehen Umfragen, Wahlergebnisse und Sitzverteilung ganz ohne Zaubertrick, sondern mit Mathe. ICH HASSE MATHE.*/
(function (window) {
  "use strict";

  var DEFAULT_SEATS = 598;
  var THRESHOLD = 5;
  var POLLING_SMOOTHING_MONTHS = 3;
  var ECONOMIC_POLLING_CONFIG = {
    punishmentThresholds: { inflation: 4, unemployment: 7, growth: 1 },
    coefficients: { unemployment: 1.00, inflation: 0.75, stagnation: 0.90 },
    supportAdjustmentMin: -15, supportAdjustmentMax: 0,
    convergenceRate: 0.75,
  };
  var ECONOMIC_CRISIS_CONFIG = {
    unemployment: { id: "economic_unemployment", crisis: 10, severe: 15, transfer: 0.5, severeTransfer: 1,
      title: "High unemployment", topic: "Unemployment has reached the economic crisis threshold." },
    inflation: { id: "economic_inflation", crisis: 6, severe: 10, transfer: 0.5, severeTransfer: 1,
      title: "High inflation", topic: "Inflation has reached the economic crisis threshold." },
    growth: { id: "economic_growth", crisis: 0, severe: -3, transfer: 0.5, severeTransfer: 1,
      title: "Economic stagnation", topic: "Economic growth has fallen into crisis." }
  };
  var ECONOMIC_RESPONSE_EFFECT_MONTHS = 3;
  var ECONOMIC_RESPONSE_EFFECT_KEYS = ["unemployed", "inflation", "economic_growth", "government_trust"];
  var DEMOGRAPHIC_MODIFIER_CONFIG = { firstTier: 5, secondTier: 5, secondWeight: 0.60, remainingWeight: 0.30, rawLimit: 30 };
  var RELATION_POLLING_BONUS_CAP = 10;
  var EVENT_POLLING_ADJUSTMENT_CAP = 10;
  var ECONOMIC_PROTEST_WEIGHTING = { afd: 5, die_linke: 0.6 };
  var STARTING_SHARES = {
    die_linke: 8, bsw: 0, greens: 23, spd: 13, fdp: 9,
    cdu: 21.6, csu: 5.4, ucd: 0, afd: 14, other: 6
  };
  var REGION_WEIGHTS = { west: 80.8, east: 19.2 };
  var SETTLEMENT_WEIGHTS = { urban: 82, rural: 18 };
  // Die gelieferten Alterswerte decken 85,3 Prozent ab und werden für die modellierte Wählerschaft normiert.
  var AGE_WEIGHTS = { age_16_19: 3.9, age_20_39: 24.2, age_40_59: 26.3, age_60_79: 23.9, age_80_plus: 7 };
  var AGE_TOTAL = Object.keys(AGE_WEIGHTS).reduce(function (sum, key) { return sum + AGE_WEIGHTS[key]; }, 0);
  // Die Profile bilden Zweitstimmen nach Regionen und Altersgruppen ab, Stadt-Land-Werte sind Schätzungen.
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
    // Jede der 20 Gruppen erhält das Produkt ihrer unabhängigen Merkmale.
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
      // Alte gespeicherte Kohortenwerte fliegen raus, damit sie das neue Modell nicht kapern.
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

  function clamp(value, minimum, maximum) {
    return Math.max(minimum, Math.min(maximum, Number(value) || 0));
  }

  function diminishingDemographicModifier(value) {
    var bounded = clamp(value, -DEMOGRAPHIC_MODIFIER_CONFIG.rawLimit, DEMOGRAPHIC_MODIFIER_CONFIG.rawLimit);
    var magnitude = Math.abs(bounded);
    var effect = Math.min(magnitude, DEMOGRAPHIC_MODIFIER_CONFIG.firstTier) +
      Math.min(Math.max(0, magnitude - DEMOGRAPHIC_MODIFIER_CONFIG.firstTier), DEMOGRAPHIC_MODIFIER_CONFIG.secondTier) * DEMOGRAPHIC_MODIFIER_CONFIG.secondWeight +
      Math.max(0, magnitude - DEMOGRAPHIC_MODIFIER_CONFIG.firstTier - DEMOGRAPHIC_MODIFIER_CONFIG.secondTier) * DEMOGRAPHIC_MODIFIER_CONFIG.remainingWeight;
    return bounded < 0 ? -effect : effect;
  }

  function boundDemographicModifiers(qualities, ids) {
    var groups = (qualities.demographic_groups || []).concat(["national"]);
    groups.forEach(function (group) {
      ids.forEach(function (id) {
        var key = group + "_" + id;
        qualities[key] = clamp(qualities[key], -DEMOGRAPHIC_MODIFIER_CONFIG.rawLimit,
          DEMOGRAPHIC_MODIFIER_CONFIG.rawLimit);
      });
    });
  }

  function economicMetrics(qualities) {
    return {
      inflation: isFinite(Number(qualities.inflation)) ? Number(qualities.inflation) : ECONOMIC_POLLING_CONFIG.punishmentThresholds.inflation,
      unemployment: isFinite(Number(qualities.unemployed)) ? Number(qualities.unemployed) : ECONOMIC_POLLING_CONFIG.punishmentThresholds.unemployment,
      growth: isFinite(Number(qualities.economic_growth)) ? Number(qualities.economic_growth) : ECONOMIC_POLLING_CONFIG.punishmentThresholds.growth
    };
  }

  function calculateEconomicPenalty(metrics) {
    metrics = metrics || {};
    var unemployment = Number(metrics.unemployment !== undefined ? metrics.unemployment : metrics.unemployed) || 0;
    var inflation = Number(metrics.inflation) || 0;
    var growth = Number(metrics.growth !== undefined ? metrics.growth : metrics.economic_growth) || 0;
    var unemploymentPenalty = Math.max(0, unemployment - ECONOMIC_POLLING_CONFIG.punishmentThresholds.unemployment) *
      ECONOMIC_POLLING_CONFIG.coefficients.unemployment;
    var inflationPenalty = Math.max(0, inflation - ECONOMIC_POLLING_CONFIG.punishmentThresholds.inflation) *
      ECONOMIC_POLLING_CONFIG.coefficients.inflation;
    var stagnationPenalty = Math.max(0, ECONOMIC_POLLING_CONFIG.punishmentThresholds.growth - growth) *
      ECONOMIC_POLLING_CONFIG.coefficients.stagnation;
    return Math.min(-ECONOMIC_POLLING_CONFIG.supportAdjustmentMin,
      unemploymentPenalty + inflationPenalty + stagnationPenalty);
  }

  function calculateEconomicScore(metrics) {
    var penalty = calculateEconomicPenalty(metrics);
    return { penalty: penalty, reward: 0, trendEffect: 0, score: -penalty };
  }

  function economicCrisisStatuses(metrics) {
    return Object.keys(ECONOMIC_CRISIS_CONFIG).reduce(function (crises, factor) {
      var config = ECONOMIC_CRISIS_CONFIG[factor];
      var value = Number(metrics[factor]) || 0;
      var isGrowth = factor === "growth";
      var active = isGrowth ? value < config.crisis : value >= config.crisis;
      if (!active) return crises;
      crises.push({
        id: config.id,
        title: config.title,
        topic: config.topic,
        severe: isGrowth ? value < config.severe : value >= config.severe,
        transfer: config.transfer,
        severeTransfer: config.severeTransfer
      });
      return crises;
    }, []);
  }

  function syncEconomicCrises(qualities, metrics) {
    var configs = Object.keys(ECONOMIC_CRISIS_CONFIG).map(function (factor) {
      return ECONOMIC_CRISIS_CONFIG[factor];
    });
    var existing = Array.isArray(qualities.active_crises) ? qualities.active_crises : [];
    var active = existing.filter(function (crisis) {
      return !crisis || !configs.some(function (config) { return crisis.id === config.id; });
    });
    if (Number(qualities.modern_scenario) !== 1 || qualities.historical_mode) {
      qualities.active_crises = active;
      return [];
    }

    var currentIndex = (Number(qualities.year) || 2017) * 12 + (Number(qualities.month) || 1);
    var crises = economicCrisisStatuses(metrics || economicMetrics(qualities));
    crises.forEach(function (crisis) {
      active.push({
        id: crisis.id,
        title: crisis.title,
        topic: crisis.topic,
        expiresAt: currentIndex,
        economic: true,
        severity: crisis.severe ? "severe" : "crisis"
      });
    });
    qualities.active_crises = active;
    return crises;
  }

  function scheduleEconomicResponseEffect(qualities, effect) {
    if (!effect || typeof effect !== "object") {
      throw new TypeError("Economic response effect must be an object.");
    }
    Object.keys(effect).forEach(function (key) {
      if (ECONOMIC_RESPONSE_EFFECT_KEYS.indexOf(key) === -1) {
        throw new RangeError("Unsupported economic response effect: " + key);
      }
    });
    var monthlyEffects = {};
    ECONOMIC_RESPONSE_EFFECT_KEYS.forEach(function (key) {
      if (effect[key] === undefined) return;
      var value = Number(effect[key]);
      if (!isFinite(value)) throw new TypeError("Economic response effect must be numeric: " + key);
      monthlyEffects[key] = value / ECONOMIC_RESPONSE_EFFECT_MONTHS;
    });
    if (!Object.keys(monthlyEffects).length) return;
    if (!Array.isArray(qualities.economic_effects)) qualities.economic_effects = [];
    var currentMonth = (Number(qualities.year) || 2017) * 12 + (Number(qualities.month) || 1);
    qualities.economic_effects.push({
      startsAt: currentMonth + 1,
      monthsRemaining: ECONOMIC_RESPONSE_EFFECT_MONTHS,
      monthlyEffects: monthlyEffects
    });
  }

  function applyScheduledEconomicResponseEffects(qualities, monthIndex) {
    var effects = Array.isArray(qualities.economic_effects) ? qualities.economic_effects : [];
    var pending = [];
    effects.forEach(function (effect) {
      if (Number(monthIndex) < Number(effect.startsAt)) {
        pending.push(effect);
        return;
      }
      ECONOMIC_RESPONSE_EFFECT_KEYS.forEach(function (key) {
        var amount = Number(effect.monthlyEffects[key]) || 0;
        if (!amount) return;
        var current = Number(qualities[key]) || 0;
        if (key === "unemployed") qualities[key] = Math.max(1, current + amount);
        else if (key === "inflation") qualities[key] = Math.max(0, current + amount);
        else if (key === "government_trust") qualities[key] = clamp(current + amount, 0, 100);
        else qualities[key] = current + amount;
      });
      effect.monthsRemaining -= 1;
      if (effect.monthsRemaining > 0) pending.push(effect);
    });
    qualities.economic_effects = pending;
  }

  function segmentEconomicTarget(metrics) {
    return calculateEconomicScore(metrics).score;
  }

  function updateEconomicPollingState(qualities, segments) {
    var monthIndex = (Number(qualities.year) || 2017) * 12 + ((Number(qualities.month) || 1) - 1);
    var metrics = economicMetrics(qualities);
    var state = qualities.economic_polling_state;
    var validState = state && Number(state.version) === 3 && state.previousMetrics && state.segmentAdjustments && state.segmentTargets && isFinite(Number(state.month));
    if (!validState || monthIndex < Number(state.month)) {
      var previousState = state;
      state = qualities.economic_polling_state = { version: 3, month: monthIndex, previousMetrics: metrics, segmentAdjustments: {}, segmentTargets: {}, lastTrend: 0 };
      ["governmentWeightStart", "governmentWeightTarget", "governmentWeights",
        "governmentWeightTransitionMonth"].forEach(function (key) {
        if (previousState && previousState[key] !== undefined) state[key] = previousState[key];
      });
      segments.forEach(function (segment) {
        var target = segmentEconomicTarget(metrics);
        state.segmentTargets[segment.key] = target;
        state.segmentAdjustments[segment.key] = clamp(target,
          ECONOMIC_POLLING_CONFIG.supportAdjustmentMin, ECONOMIC_POLLING_CONFIG.supportAdjustmentMax);
      });
      updateGovernmentPollingWeights(state, qualities, monthIndex);
      return state;
    }
    var monthsPassed = monthIndex - Number(state.month);
    if (monthsPassed > 0) {
      segments.forEach(function (segment) {
        var target = segmentEconomicTarget(metrics);
        var current = Number(state.segmentAdjustments[segment.key]) || 0;
        state.segmentTargets[segment.key] = target;
        for (var month = 0; month < monthsPassed; month++) current += (target - current) * ECONOMIC_POLLING_CONFIG.convergenceRate;
        state.segmentAdjustments[segment.key] = clamp(current, ECONOMIC_POLLING_CONFIG.supportAdjustmentMin, ECONOMIC_POLLING_CONFIG.supportAdjustmentMax);
      });
      state.previousMetrics = metrics;
      state.month = monthIndex;
      state.lastTrend = 0;
    }
    segments.forEach(function (segment) {
      if (state.segmentAdjustments[segment.key] === undefined) state.segmentAdjustments[segment.key] = 0;
      state.segmentTargets[segment.key] = segmentEconomicTarget(metrics);
    });
    updateGovernmentPollingWeights(state, qualities, monthIndex);
    return state;
  }

  function updateGovernmentPollingWeights(state, qualities, monthIndex) {
    var ids = Array.isArray(qualities.parties) ? qualities.parties : window.partySystem.activeIds();
    var governmentIds = Array.isArray(qualities.government_parties) ? qualities.government_parties : [];
    var target = {};
    ids.forEach(function (id) { target[id] = isGovernmentParty(id, governmentIds) ? 1 : 0; });
    var hasTransition = state.governmentWeightStart && state.governmentWeightTarget &&
      isFinite(Number(state.governmentWeightTransitionMonth));
    if (!hasTransition) {
      state.governmentWeightStart = Object.assign({}, target);
      state.governmentWeightTarget = Object.assign({}, target);
      state.governmentWeights = Object.assign({}, target);
      state.governmentWeightTransitionMonth = monthIndex;
      return;
    }

    var elapsed = Math.max(0, Math.min(POLLING_SMOOTHING_MONTHS,
      monthIndex - Number(state.governmentWeightTransitionMonth)));
    var current = {};
    ids.forEach(function (id) {
      var start = Number(state.governmentWeightStart[id]);
      var destination = Number(state.governmentWeightTarget[id]);
      if (!isFinite(start)) start = target[id];
      if (!isFinite(destination)) destination = target[id];
      current[id] = start + (destination - start) * elapsed / POLLING_SMOOTHING_MONTHS;
    });
    var changed = ids.some(function (id) {
      return Math.abs(target[id] - Number(state.governmentWeightTarget[id] || 0)) > 0.000001;
    });
    if (changed) {
      state.governmentWeightStart = Object.assign({}, current);
      state.governmentWeightTarget = Object.assign({}, target);
      state.governmentWeightTransitionMonth = monthIndex;
    }
    state.governmentWeights = current;
  }

  function applyEconomicGovernmentTransfer(shares, ids, governmentIds, adjustment, governmentWeights, metrics) {
    var output = {};
    var total = ids.reduce(function (sum, id) { return sum + Math.max(0, Number(shares[id]) || 0); }, 0);
    if (!total) { ids.forEach(function (id) { output[id] = 0; }); return output; }
    ids.forEach(function (id) { output[id] = 100 * Math.max(0, Number(shares[id]) || 0) / total; });
    var governmentPortions = {};
    var oppositionPortions = {};
    var governmentShare = ids.reduce(function (sum, id) {
      var weight = governmentWeights && isFinite(Number(governmentWeights[id])) ?
        clamp(governmentWeights[id], 0, 1) : (isGovernmentParty(id, governmentIds) ? 1 : 0);
      governmentPortions[id] = output[id] * weight;
      oppositionPortions[id] = output[id] - governmentPortions[id];
      return sum + governmentPortions[id];
    }, 0);
    var oppositionShare = 100 - governmentShare;
    var transfer = clamp(governmentShare + Number(adjustment || 0), 0, 100) - governmentShare;
    transfer = transfer > 0 ? Math.min(transfer, oppositionShare, governmentShare) :
      Math.max(transfer, -governmentShare, -oppositionShare);
    var targetGovernment = governmentShare + transfer;
    var targetOpposition = 100 - targetGovernment;
    var oppositionRecipients = ids.filter(function (id) { return oppositionPortions[id] > 0; });
    var redistributedOpposition = Object.assign({}, oppositionPortions);
    if (transfer < 0) {
      distributeProtestWeightedDiscontent(redistributedOpposition, ids, oppositionRecipients, -transfer, 0);
    } else if (transfer > 0 && oppositionShare > 0) {
      ids.forEach(function (id) {
        redistributedOpposition[id] *= targetOpposition / oppositionShare;
      });
    }
    ids.forEach(function (id) {
      var governmentShareForParty = governmentShare > 0 ?
        governmentPortions[id] * targetGovernment / governmentShare : governmentPortions[id];
      output[id] = governmentShareForParty + redistributedOpposition[id];
    });
    return output;
  }

  function applyEnemyTargetTransfers(shares, ids, targets) {
    var targetIds = (Array.isArray(targets) ? targets : []).map(function (id) { return String(id).toLowerCase(); })
      .filter(function (id, index, list) { return ids.indexOf(id) !== -1 && list.indexOf(id) === index; });
    targetIds.forEach(function (targetId) {
      var loss = Math.min(0.75, Math.max(0, Number(shares[targetId]) || 0));
      if (!loss) return;
      var recipients = ids.filter(function (id) { return id !== targetId && targetIds.indexOf(id) === -1; });
      if (!recipients.length) recipients = ids.filter(function (id) { return id !== targetId; });
      var pool = recipients.reduce(function (total, id) { return total + Math.max(0, Number(shares[id]) || 0); }, 0);
      if (!pool) return;
      shares[targetId] -= loss;
      recipients.forEach(function (id) {
        shares[id] = (Number(shares[id]) || 0) + loss * Math.max(0, Number(shares[id]) || 0) / pool;
      });
    });
    return shares;
  }

  function applyBswSplitPollingTransfer(shares, qualities, ids, segment) {
    if (ids.indexOf("bsw") === -1) return shares;
    var transfers = qualities.bsw_split_polling_transfers ||
      (qualities.bsw_split_polling_transfers = {});
    if (Number(qualities.bsw_split_polling_seed_pending) === 1 &&
        !Object.prototype.hasOwnProperty.call(transfers, segment.key)) {
      var transfer = {};
      var isTargetDemographic = segment.region === "east" || segment.settlement === "rural" ||
        segment.age === "age_60_79" || segment.age === "age_80_plus";
      if (isTargetDemographic) {
        var linkeSupport = Math.max(0, Number(shares.die_linke) || 0);
        var linkeLoss = linkeSupport / 3;
        if (linkeLoss > 0) transfer.die_linke = -linkeLoss;
        var conservativeIds = ids.filter(function (id) {
          return id === "cdu" || id === "csu" || id === "ucd";
        });
        var conservativeSupport = conservativeIds.reduce(function (sum, id) {
          return sum + Math.max(0, Number(shares[id]) || 0);
        }, 0);
        var conservativeLoss = conservativeSupport * 0.2;
        if (conservativeSupport > 0) {
          conservativeIds.forEach(function (id) {
            var loss = conservativeLoss * Math.max(0, Number(shares[id]) || 0) / conservativeSupport;
            if (loss > 0) transfer[id] = -loss;
          });
        }
        transfer.bsw = linkeLoss + conservativeLoss;
      }
      transfers[segment.key] = transfer;
    }

    var segmentTransfer = transfers[segment.key] || {};
    var received = 0;
    Object.keys(segmentTransfer).forEach(function (id) {
      if (id === "bsw" || ids.indexOf(id) === -1) return;
      var requestedLoss = Math.max(0, -(Number(segmentTransfer[id]) || 0));
      var actualLoss = Math.min(requestedLoss, Math.max(0, Number(shares[id]) || 0));
      shares[id] = Math.max(0, (Number(shares[id]) || 0) - actualLoss);
      received += actualLoss;
    });
    shares.bsw = (Number(shares.bsw) || 0) + received;
    return shares;
  }

  function getSpdCoalitionPollingLosses(qualities, ids, governmentIds) {
    var losses = qualities.spd_coalition_polling_losses ||
      (qualities.spd_coalition_polling_losses = []);
    var coalition = Number(qualities.government_active) === 1 &&
      ids.indexOf("spd") !== -1 && isGovernmentParty("spd", governmentIds) &&
      governmentIds.some(function(id) {
        return id === "cdu" || id === "csu" || id === "ucd" || id === "fdp";
      });
    if (!coalition) return losses;

    var monthIndex = (Number(qualities.year) || 2017) * 12 + ((Number(qualities.month) || 1) - 1);
    if (losses.some(function(loss) { return Number(loss.month) === monthIndex; })) return losses;
    var roll = Math.random();
    losses.push({
      month: monthIndex,
      amount: roll < 0.4 ? 1 : (roll < 0.5 ? 2 : 0),
      demographic: null
    });
    return losses;
  }

  function transferPollingLossFromSegment(shares, ids, amount) {
    var spdShare = Math.max(0, Number(shares.spd) || 0);
    var recipientIds = ids.filter(function(id) { return id !== "spd"; });
    var recipientTotal = recipientIds.reduce(function(sum, id) {
      return sum + Math.max(0, Number(shares[id]) || 0);
    }, 0);
    var loss = Math.min(Math.max(0, Number(amount) || 0), spdShare);
    if (!loss || !recipientTotal) return 0;
    shares.spd = spdShare - loss;
    recipientIds.forEach(function(id) {
      shares[id] = (Number(shares[id]) || 0) +
        loss * Math.max(0, Number(shares[id]) || 0) / recipientTotal;
    });
    return loss;
  }

  function applySpdCoalitionPollingLosses(segmentShares, segments, ids, losses) {
    var candidates = segments.filter(function(segment) {
      return Number(segment.weight) > 0 && segmentShares[segment.key];
    });
    losses.forEach(function(loss) {
      var remaining = Math.max(0, Number(loss.amount) || 0);
      if (!remaining) return;
      if (!loss.demographic) {
        var eligible = candidates.filter(function(segment) {
          return segment.weight * Math.max(0, Number(segmentShares[segment.key].spd) || 0) >= remaining;
        });
        var choices = eligible.length ? eligible : candidates.filter(function(segment) {
          return Math.max(0, Number(segmentShares[segment.key].spd) || 0) > 0;
        });
        if (!choices.length) return;
        loss.demographic = choices[Math.floor(Math.random() * choices.length)].key;
      }

      var target = candidates.filter(function(segment) { return segment.key === loss.demographic; })[0];
      if (!target) return;
      var targetShares = segmentShares[target.key];
      var targetAvailable = target.weight * Math.max(0, Number(targetShares.spd) || 0);
      var targetLoss = Math.min(remaining, targetAvailable);
      var actualTargetLoss = transferPollingLossFromSegment(targetShares, ids, targetLoss / target.weight);
      remaining -= actualTargetLoss * target.weight;
      if (remaining <= 0.000001) return;

      var otherSegments = candidates.filter(function(segment) { return segment.key !== target.key; });
      var otherAvailable = otherSegments.reduce(function(sum, segment) {
        return sum + segment.weight * Math.max(0, Number(segmentShares[segment.key].spd) || 0);
      }, 0);
      var spill = Math.min(remaining, otherAvailable);
      if (!spill || !otherAvailable) return;
      otherSegments.forEach(function(segment) {
        var shares = segmentShares[segment.key];
        var available = segment.weight * Math.max(0, Number(shares.spd) || 0);
        var nationalLoss = spill * available / otherAvailable;
        transferPollingLossFromSegment(shares, ids, nationalLoss / segment.weight);
      });
    });
  }

  function transferFromPartyToOthers(shares, ids, partyId, amount) {
    var loss = Math.min(Math.max(0, Number(amount) || 0), Math.max(0, Number(shares[partyId]) || 0));
    var recipients = ids.filter(function (id) { return id !== partyId; });
    var pool = recipients.reduce(function (total, id) { return total + Math.max(0, Number(shares[id]) || 0); }, 0);
    if (!loss || !pool) return shares;
    shares[partyId] -= loss;
    recipients.forEach(function (id) {
      shares[id] = (Number(shares[id]) || 0) + loss * Math.max(0, Number(shares[id]) || 0) / pool;
    });
    return shares;
  }

  function transferFromOthersToParty(shares, ids, partyId, amount) {
    var donors = ids.filter(function (id) { return id !== partyId; });
    var pool = donors.reduce(function (total, id) { return total + Math.max(0, Number(shares[id]) || 0); }, 0);
    var gain = Math.min(Math.max(0, Number(amount) || 0), pool);
    if (!gain || !pool) return shares;
    donors.forEach(function (id) {
      shares[id] = Math.max(0, (Number(shares[id]) || 0) - gain * Math.max(0, Number(shares[id]) || 0) / pool);
    });
    shares[partyId] = (Number(shares[partyId]) || 0) + gain;
    return shares;
  }

  function isGovernmentParty(id, governmentIds) {
    var key = String(id).toLowerCase();
    var government = governmentIds.map(function (partyId) { return String(partyId).toLowerCase(); });
    return government.indexOf(key) !== -1 ||
      (key === "ucd" && (government.indexOf("cdu") !== -1 || government.indexOf("csu") !== -1)) ||
      ((key === "cdu" || key === "csu") && government.indexOf("ucd") !== -1);
  }

  function distributeProtestWeightedDiscontent(shares, ids, recipients, amount, crisisSeverity) {
    var recipientIds = recipients.filter(function (id) { return ids.indexOf(id) !== -1; });
    var weights = {};
    crisisSeverity = clamp(crisisSeverity, 0, 1);
    recipientIds.forEach(function (id) {
      weights[id] = Math.max(0, Number(shares[id]) || 0);
      if (ECONOMIC_PROTEST_WEIGHTING[id]) {
        weights[id] *= 1 + ECONOMIC_PROTEST_WEIGHTING[id] * crisisSeverity;
      }
    });
    var totalWeight = recipientIds.reduce(function (sum, id) { return sum + weights[id]; }, 0);
    var gain = Math.min(Math.max(0, Number(amount) || 0), 100);
    if (!gain || !totalWeight) return shares;
    recipientIds.forEach(function (id) {
      shares[id] = (Number(shares[id]) || 0) + gain * weights[id] / totalWeight;
    });
    return shares;
  }

  function transferToProtestWeightedOpposition(shares, ids, donors, recipients, amount, crisisSeverity) {
    var donorIds = donors.filter(function (id) { return ids.indexOf(id) !== -1; });
    var recipientIds = recipients.filter(function (id) { return ids.indexOf(id) !== -1; });
    var donorPool = donorIds.reduce(function (sum, id) { return sum + Math.max(0, Number(shares[id]) || 0); }, 0);
    var recipientPool = recipientIds.reduce(function (sum, id) { return sum + Math.max(0, Number(shares[id]) || 0); }, 0);
    var loss = Math.min(Math.max(0, Number(amount) || 0), donorPool);
    if (!loss || !donorPool || !recipientPool) return shares;
    donorIds.forEach(function (id) {
      shares[id] = Math.max(0, (Number(shares[id]) || 0) - loss * Math.max(0, Number(shares[id]) || 0) / donorPool);
    });
    return distributeProtestWeightedDiscontent(shares, ids, recipientIds, loss, crisisSeverity);
  }

  function applyEconomicCrisisPollingTransfer(shares, ids, governmentIds, crises) {
    var requestedTransfer = 0;
    var severityTotal = 0;
    (Array.isArray(crises) ? crises : []).forEach(function (crisis) {
      var amount = crisis.severe ? crisis.severeTransfer : crisis.transfer;
      requestedTransfer += Number(amount) || 0;
      severityTotal += (Number(amount) || 0) * (crisis.severe ? 1 : 0.5);
    });
    var transfer = Math.min(requestedTransfer, 2);
    if (!transfer) return shares;
    var donors = ids.filter(function (id) { return isGovernmentParty(id, governmentIds); });
    var recipients = ids.filter(function (id) { return !isGovernmentParty(id, governmentIds); });
    return transferToProtestWeightedOpposition(shares, ids, donors, recipients, transfer,
      severityTotal / transfer);
  }

  function transferGovernmentDiscontent(shares, ids, governmentIds, amount) {
    var donors = ids.filter(function (id) { return isGovernmentParty(id, governmentIds); });
    var recipients = ids.filter(function (id) { return !isGovernmentParty(id, governmentIds); });
    return transferToProtestWeightedOpposition(shares, ids, donors, recipients, amount);
  }

  function applyCorePollingEffects(shares, qualities, ids) {
    var baseline = ensureCorePollingState(qualities);
    var government = Array.isArray(qualities.government_parties) ? qualities.government_parties : [];
    var radioStrength = Math.max(0, Math.min(9, Number(qualities.radio) || 0));
    var discourseScale = 1 / (1 + radioStrength * 0.12);
    var changes = {
      governmentTrust: (qualities.government_trust - baseline.governmentTrust),
      governmentApproval: (Number(qualities.government_approval) || 50) - baseline.governmentApproval,
      polarization: (qualities.political_polarization - baseline.polarization) / 10
    };
    var governmentDiscontentChange = ids.reduce(function (sum, id) {
      if (!isGovernmentParty(id, government)) return sum;
      var sensitivity = (window.partySystem.get(id) || {}).pollingSensitivity || {};
      return sum + 0.5 * (changes.governmentTrust * (Number(sensitivity.governmentTrust) || 0) +
        changes.governmentApproval * 0.04);
    }, 0);
    var redirectDiscontent = governmentDiscontentChange < 0;
    ids.forEach(function (id) {
      var party = window.partySystem.get(id) || {};
      var sensitivity = party.pollingSensitivity || {};
      var incumbent = isGovernmentParty(id, government);
      var change = discourseScale * changes.polarization * (Number(sensitivity.polarization) || 0);
      if (!redirectDiscontent) {
        change += changes.governmentTrust * (Number(sensitivity.governmentTrust) || 0) * (incumbent ? 1 : -1);
        change += changes.governmentApproval * (incumbent ? 0.04 : -0.04);
      }
      change *= 0.5;
      shares[id] = Math.max(0, (Number(shares[id]) || 0) + change);
    });
    var total = ids.reduce(function (sum, id) { return sum + (Number(shares[id]) || 0); }, 0) || 1;
    ids.forEach(function (id) { shares[id] = 100 * (Number(shares[id]) || 0) / total; });
    if (redirectDiscontent) transferGovernmentDiscontent(shares, ids, government, -governmentDiscontentChange);
    return shares;
  }

  function applyLowTrustGovernmentPenalty(shares, qualities, ids) {
    var accumulated = qualities.government_polling_decay || {};
    var government = Array.isArray(qualities.government_parties) ? qualities.government_parties : [];
    var opposition = ids.filter(function (id) { return !isGovernmentParty(id, government); });
    ids.forEach(function (id) {
      var penalty = Math.max(0, Number(accumulated[String(id).toLowerCase()]) || 0);
      if (!penalty || isGovernmentParty(id, government)) return;
      shares[id] = Math.max(0, (Number(shares[id]) || 0) - penalty);
    });
    var total = ids.reduce(function (sum, id) { return sum + (Number(shares[id]) || 0); }, 0) || 1;
    ids.forEach(function (id) { shares[id] = 100 * (Number(shares[id]) || 0) / total; });
    ids.forEach(function (id) {
      if (!isGovernmentParty(id, government)) return;
      var penalty = Math.max(0, Number(accumulated[String(id).toLowerCase()]) || 0);
      transferToProtestWeightedOpposition(shares, ids, [id], opposition, penalty);
    });
    return shares;
  }

  function applyCardInactivityPollingPenalty(shares, qualities, ids) {
    if (Number(qualities.modern_scenario) !== 1 || qualities.historical_mode) return shares;
    var spdInGovernment = Number(qualities.spd_in_government) === 1 && ids.indexOf("spd") !== -1;
    var monthIndex = (Number(qualities.year) || 2017) * 12 + (Number(qualities.month) || 1) + (Number(qualities.month_actions) > 0 ? 1 : 0);
    var lastGovernmentUse = spdInGovernment ? Number(qualities.government_affairs_last_action_month) : monthIndex;
    if (spdInGovernment && (!isFinite(lastGovernmentUse) || lastGovernmentUse <= 0)) {
      lastGovernmentUse = monthIndex;
      qualities.government_affairs_last_action_month = monthIndex;
    }
    var governmentOverdue = spdInGovernment && monthIndex - lastGovernmentUse > 6;
    var penalty = governmentOverdue ? 5 : 0;
    var activeCrises = (spdInGovernment && Array.isArray(qualities.active_crises) ? qualities.active_crises : []).filter(function(crisis) {
      return crisis && Number(crisis.expiresAt) >= monthIndex;
    });
    if (activeCrises.length) {
      var crisisSince = Number(qualities.crisis_card_inactivity_since);
      if (!isFinite(crisisSince) || crisisSince <= 0) {
        crisisSince = monthIndex;
        qualities.crisis_card_inactivity_since = crisisSince;
      }
      var cooldownMonths = Math.max(0, Number(qualities.crisis_card_cooldown_months) || 6);
      var crisisOverdue = monthIndex - crisisSince > cooldownMonths + 3;
      if (crisisOverdue) penalty += 7;
    } else {
      qualities.crisis_card_inactivity_since = null;
      var crisisOverdue = false;
    }
    var queueWarning = function(id, pendingKey, reportedKey, overdue) {
      var queue = Array.isArray(qualities.pending_event_queue) ? qualities.pending_event_queue : (qualities.pending_event_queue = []);
      if (overdue) {
        if (Number(qualities[reportedKey]) !== 1) {
          qualities[pendingKey] = 1;
          qualities[reportedKey] = 1;
          var existing = queue.indexOf(id);
          if (existing !== -1) queue.splice(existing, 1);
          queue.unshift(id);
        }
      } else {
        qualities[pendingKey] = 0;
        qualities[reportedKey] = 0;
        qualities.pending_event_queue = queue.filter(function(eventId) { return eventId !== id; });
      }
    };
    queueWarning("government_card_inactivity", "government_card_inactivity_event_pending", "government_card_inactivity_event_reported", governmentOverdue);
    queueWarning("crisis_card_inactivity", "crisis_card_inactivity_event_pending", "crisis_card_inactivity_event_reported", crisisOverdue);
    if (!penalty) return shares;
    if (!spdInGovernment) return shares;
    return transferToProtestWeightedOpposition(shares, ids, ["spd"],
      ids.filter(function (id) { return !isGovernmentParty(id, ["spd"]); }), penalty);
  }

  function voteShares(qualities, options) {
    options = options || {};
    ensureCorePollingState(qualities);
    var partySystem = window.partySystem;
    var pollingProfile = pollingProfileFor(qualities);
    var ids = Array.isArray(qualities.parties) ? qualities.parties.filter(function (id) { return !!partySystem.get(id); }) : partySystem.activeIds();
    initializeDemographics(qualities);
    boundDemographicModifiers(qualities, ids);
    var modernEconomicPolling = Number(qualities.modern_scenario) === 1 && !qualities.historical_mode;
    var currentEconomicMetrics = modernEconomicPolling ? economicMetrics(qualities) : null;
    var economicState = modernEconomicPolling ? updateEconomicPollingState(qualities, qualities.demographic_segments) : null;
    var activeEconomicCrises = modernEconomicPolling ? syncEconomicCrises(qualities, currentEconomicMetrics) : [];
    var governmentIds = (Array.isArray(qualities.government_parties) ? qualities.government_parties : []).map(function (id) { return String(id).toLowerCase(); });
    var coalitionPollingLosses = getSpdCoalitionPollingLosses(qualities, ids, governmentIds);
    var result = {};
    ids.forEach(function (id) { result[id] = 0; });
    var segmentShareResults = {};
    var groupResults = {};
    qualities.demographic_groups.forEach(function (group) {
      groupResults[group] = {};
      ids.forEach(function (id) { groupResults[group][id] = 0; });
    });
    qualities.demographic_segments.forEach(function (segment) {
      var modifiers = {};
      ids.forEach(function (id) {
        var accumulated = ["national", segment.region, segment.settlement, segment.age].reduce(function (sum, group) {
          return sum + (Number(qualities[group + "_" + id]) || 0);
        }, 0);
        modifiers[id] = diminishingDemographicModifier(accumulated);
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
      var segmentShares = {};
      ids.forEach(function (id) { segmentShares[id] = 100 * raw[id] / rawTotal; });
      if (economicState) {
        segmentShares = applyEconomicGovernmentTransfer(segmentShares, ids, governmentIds,
          economicState.segmentAdjustments[segment.key] || 0, economicState.governmentWeights,
          null);
      }
      segmentShares = applyEconomicCrisisPollingTransfer(segmentShares, ids, governmentIds, activeEconomicCrises);
      segmentShares = applyEnemyTargetTransfers(segmentShares, ids, qualities.enemy_targets);
      if (!options.excludeStreet) segmentShares = applyStreetEffects(segmentShares, qualities, ids);
      segmentShares = applyBswSplitPollingTransfer(segmentShares, qualities, ids, segment);
      segmentShareResults[segment.key] = segmentShares;
    });
    applySpdCoalitionPollingLosses(segmentShareResults, qualities.demographic_segments, ids, coalitionPollingLosses);
    qualities.demographic_segments.forEach(function (segment) {
      var segmentShares = segmentShareResults[segment.key];
      ids.forEach(function (id) {
        var share = segmentShares[id];
        result[id] += segment.weight * share;
        groupResults[segment.region][id] += segment.weight / (REGION_WEIGHTS[segment.region] / 100) * share;
        groupResults[segment.settlement][id] += segment.weight / (SETTLEMENT_WEIGHTS[segment.settlement] / 100) * share;
        groupResults[segment.age][id] += segment.weight / (AGE_WEIGHTS[segment.age] / AGE_TOTAL) * share;
      });
    });
    if (Number(qualities.bsw_split_polling_seed_pending) === 1 && ids.indexOf("bsw") !== -1) {
      qualities.bsw_split_polling_seed_pending = 0;
    }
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
    var pollingBonuses = qualities.polling_bonuses || (qualities.polling_bonuses = {});
    var bonusByParty = {};
    var bonusTotal = ids.reduce(function (sum, id) {
      bonusByParty[id] = clamp(pollingBonuses[id], 0, RELATION_POLLING_BONUS_CAP) * 0.5;
      pollingBonuses[id] = clamp(pollingBonuses[id], 0, RELATION_POLLING_BONUS_CAP);
      return sum + bonusByParty[id];
    }, 0);
    var donorTotal = ids.reduce(function (sum, id) { return sum + Math.max(0, Number(result[id]) || 0); }, 0);
    if (bonusTotal && donorTotal) {
      var fundedBonusTotal = Math.min(bonusTotal, donorTotal);
      var bonusScale = fundedBonusTotal / bonusTotal;
      ids.forEach(function (id) {
        result[id] = Math.max(0, (Number(result[id]) || 0) - fundedBonusTotal *
          Math.max(0, Number(result[id]) || 0) / donorTotal);
      });
      ids.forEach(function (id) { result[id] += bonusByParty[id] * bonusScale; });
    }
    var rawEventPolling = qualities.event_polling_adjustments || {};
    var eventPolling = {};
    ids.forEach(function (id) {
      eventPolling[id] = clamp(rawEventPolling[id], -EVENT_POLLING_ADJUSTMENT_CAP, EVENT_POLLING_ADJUSTMENT_CAP);
      rawEventPolling[id] = eventPolling[id];
    });
    ids.filter(function (id) { return (Number(eventPolling[id]) || 0) < 0; })
      .concat(ids.filter(function (id) { return (Number(eventPolling[id]) || 0) > 0; }))
      .forEach(function (id) {
      var adjustment = (Number(eventPolling[id]) || 0) * 0.5;
      if (!adjustment) return;
      var others = ids.filter(function (other) { return other !== id; });
      var pool = others.reduce(function (sum, other) { return sum + Math.max(0, result[other] || 0); }, 0);
      if (adjustment > 0 && pool > 0) {
        var gain = Math.min(adjustment, pool);
        others.forEach(function (other) { result[other] -= gain * Math.max(0, result[other] || 0) / pool; });
        result[id] += gain;
      } else if (adjustment < 0 && result[id] > 0 &&
          isGovernmentParty(id, Array.isArray(qualities.government_parties) ? qualities.government_parties : [])) {
        var governmentParties = (Array.isArray(qualities.government_parties) ? qualities.government_parties : []).map(function (partyId) {
          return String(partyId).toLowerCase();
        });
        transferToProtestWeightedOpposition(result, ids, [id],
          ids.filter(function (other) { return !isGovernmentParty(other, governmentParties); }), -adjustment);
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
    applyCardInactivityPollingPenalty(result, qualities, ids);
    if (!options.excludeJiggle) applyMonthlyPollingJiggle(result, qualities, ids);
    var finalShares = applyGuaranteedPollingShare(result, qualities, ids, "bsw");
    if (!options.excludePollingTransition) finalShares = smoothPollingShares(finalShares, qualities, ids);
    finalShares = applyGuaranteedPollingShare(finalShares, qualities, ids, "bsw");
    finalShares = applyPollingPointIncrease(finalShares, ids, "bsw", qualities.bsw_polling_rise_bonus);
    var nationalPollingShift = {};
    ids.forEach(function (id) {
      nationalPollingShift[id] = (Number(finalShares[id]) || 0) - (Number(demographicBaseOverall[id]) || 0);
    });

    // Nationale Umfrageeffekte bewegen alle Gruppen gemeinsam und lassen ihre regionalen Abstände bestehen.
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

    // Die Regionen teilen die Wählerschaft vollständig auf, daher ergibt sich daraus der nationale Wert.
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
    state.target = state.target || {};
    state.displayed = state.displayed || {};
    state.remaining = state.remaining || {};
    state.monthsLeft = state.monthsLeft || {};
    if (!state.initialized) {
      ids.forEach(function (id) {
        state.displayed[id] = Number(targetShares[id]) || 0;
        state.target[id] = Number(targetShares[id]) || 0;
      });
      state.month = month;
      state.initialized = true;
    } else if (ids.some(function (id) { return !Object.prototype.hasOwnProperty.call(state.displayed, id); })) {
      state.displayed = {};
      state.target = {};
      state.remaining = {};
      state.monthsLeft = {};
      ids.forEach(function (id) {
        state.displayed[id] = Number(targetShares[id]) || 0;
        state.target[id] = Number(targetShares[id]) || 0;
      });
      state.month = month;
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
          state.monthsLeft[id] = POLLING_SMOOTHING_MONTHS;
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

  // Volle Zufallswerte bleiben save-stabil, die sichtbare Schwankung nutzt nur die halbe Dosis.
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
    if (ids.indexOf("afd") !== -1 && swing > 0) transferFromPartyToOthers(shares, ids, "afd", swing);
    else if (ids.indexOf("afd") !== -1 && swing < 0) transferFromOthersToParty(shares, ids, "afd", -swing * 0.5);
    if (ids.indexOf("spd") !== -1) transferFromPartyToOthers(shares, ids, "spd", backlash + leftPenalty);
    if (ids.indexOf("afd") !== -1) transferFromPartyToOthers(shares, ids, "afd", rightPenalty);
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
      // Trendpfeile folgen dem sichtbaren Umfragewert und ignorieren UI-Rauschen unter einem Zehntelpunkt.
      var currentDisplay = Math.round((Number(current[id]) || 0) * 10);
      var previousDisplay = Math.round((Number(previous.shares[id]) || 0) * 10);
      if (currentDisplay > previousDisplay) trends[id] = { direction: "up" };
      else if (currentDisplay < previousDisplay) trends[id] = { direction: "down" };
    });
    // Die Richtung bleibt sichtbar, bis sich der angezeigte Stimmenanteil erneut ändert.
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
    // Sitze folgen den Stimmen und nicht der Lautstärke, das Parlament ist keine Kommentarspalte.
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
    var outgoing = Array.isArray(qualities.government_parties) ? qualities.government_parties.map(function(id) { return String(id).toLowerCase(); }) : [];
    var outgoingSet = {};
    outgoing.forEach(function(id) { outgoingSet[id] = true; });
    var isOutgoingParty = function(id) {
      id = String(id).toLowerCase();
      return !!outgoingSet[id] || (id === "ucd" && (outgoingSet.cdu || outgoingSet.csu)) ||
        ((id === "cdu" || id === "csu") && outgoingSet.ucd);
    };
    var ids = Object.keys(seats).filter(function (id) {
      return id !== "other" && Number(seats[id]) > 0 && isOutgoingParty(id);
    });
    var unionIds = outgoingSet.cdu && outgoingSet.csu ? ids.filter(function (id) { return id === "cdu" || id === "csu"; }) : [];
    var cdu = window.partySystem.get("cdu"), csu = window.partySystem.get("csu");
    var isUnion = unionIds.length > 1 && cdu && csu && cdu.parliamentaryGroup === csu.parliamentaryGroup;
    if (isUnion) {
      ids = ids.filter(function (id) { return id !== "csu"; });
      seats.cdu = (Number(seats.cdu) || 0) + (Number(seats.csu) || 0);
    }
    ids.sort(function (a, b) { return (Number(seats[b]) || 0) - (Number(seats[a]) || 0); });
    var leader = ids[0] || (outgoing.filter(function(id) { return id !== "other"; })[0]) || String(qualities.chancellor_party || "").toLowerCase() || "spd";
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

  function collapseCoalition(qualities, reason, monthsUntilElection) {
    var outgoing = Array.isArray(qualities.government_parties) ? qualities.government_parties.slice() : [];
    if (outgoing.length < 2 || qualities.historical_mode || Number(qualities.modern_scenario) !== 1 ||
        Number(qualities.coalition_collapse_event_pending) === 1) return false;
    qualities.coalition_collapse_former_parties = outgoing;
    qualities.coalition_collapse_reason = reason || "Coalition dissent reached a breaking point.";
    qualities.coalition_collapse_event_pending = 1;
    qualities.coalition_collapse_event_reported = 1;
    scheduleEarlyElection(qualities, monthsUntilElection || 3);
    installCaretaker(qualities);
    qualities.coalition_dissent = 0;
    var queue = qualities.pending_event_queue || (qualities.pending_event_queue = []);
    if (queue.indexOf("coalition_collapse") === -1) queue.unshift("coalition_collapse");
    qualities.has_event = 1;
    return true;
  }

  function recordCrisisCardUse(qualities, monthIndex, cooldownMonths) {
    qualities.crisis_card_last_action_month = Number(monthIndex) || (Number(qualities.year) || 2017) * 12 + (Number(qualities.month) || 1);
    qualities.crisis_card_inactivity_since = qualities.crisis_card_last_action_month;
    qualities.crisis_card_cooldown_months = Math.max(0, Number(cooldownMonths) || 6);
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
    target = Math.max(target, Math.max(0, Number(shares[partyId]) || 0));
    var otherTotal = ids.reduce(function(sum, id) { return sum + (id === partyId ? 0 : Math.max(0, Number(shares[id]) || 0)); }, 0);
    ids.forEach(function(id) {
      if (id !== partyId) shares[id] = otherTotal ? Math.max(0, Number(shares[id]) || 0) * (100 - target) / otherTotal : 0;
    });
    shares[partyId] = target;
    return shares;
  }

  function applyPollingPointIncrease(shares, ids, partyId, amount) {
    if (ids.indexOf(partyId) === -1) return shares;
    var partyShare = Math.max(0, Number(shares[partyId]) || 0);
    var donorIds = ids.filter(function(id) { return id !== partyId; });
    var donorTotal = donorIds.reduce(function(sum, id) {
      return sum + Math.max(0, Number(shares[id]) || 0);
    }, 0);
    var increase = Math.min(Math.max(0, Number(amount) || 0), donorTotal);
    if (!increase || !donorTotal) return shares;
    donorIds.forEach(function(id) {
      shares[id] = Math.max(0, Number(shares[id]) || 0) * (donorTotal - increase) / donorTotal;
    });
    shares[partyId] = partyShare + increase;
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
    collapseCoalition: collapseCoalition,
    recordCrisisCardUse: recordCrisisCardUse,
    guaranteePartyPollingShare: guaranteePartyPollingShare,
    calculateEconomicScore: calculateEconomicScore,
    calculateEconomicPenalty: calculateEconomicPenalty,
    syncEconomicCrises: syncEconomicCrises,
    economicCrisisStatuses: economicCrisisStatuses,
    applyEconomicCrisisPollingTransfer: applyEconomicCrisisPollingTransfer,
    scheduleEconomicResponseEffect: scheduleEconomicResponseEffect,
    applyScheduledEconomicResponseEffects: applyScheduledEconomicResponseEffects,
    applyEconomicGovernmentTransfer: applyEconomicGovernmentTransfer,
    demographicSegments: demographicSegments,
    recordResult: recordResult,
    installCaretaker: installCaretaker
  };
}(window));

// wieso tuhe ich mir das an?
