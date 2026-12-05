(function() {
  var game;
  var ui;
  var cooldownTimerNames = [
    'advisor_action', 'confronting_far_right', 'fundraising', 'ideology',
    'inter_party_relationships', 'international_relations', 'iron_front', 'media',
    'enemies', 'party_organizations', 'rally', 'reichsbanner', 'shuffle_leadership',
    'streetfighting', 'party_disunity', 'domestic_enemies', 'fiscal_policy',
    'foreign_policy', 'judiciary', 'labor_affairs', 'military_policy', 'police',
    'shuffle_cabinet', 'social_welfare', 'homosexual_rights', 'economic_policy',
    'coalition_affairs', 'womens_rights', 'economic_democracy', 'constitutional_reform',
    'labor_rights', 'education_science', 'health_policy', 'environment_policy', 'energy_policy',
    'transportation_policy', 'transport_policy', 'campaigning'
  ];

  window.dasSystemEnsureCooldownTimers = function(qualities) {
    var timers = Array.isArray(qualities.timers) ? qualities.timers : [];
    cooldownTimerNames.forEach(function(timer) {
      if (timers.indexOf(timer) === -1) timers.push(timer);
    });
    qualities.timers = timers.filter(function(timer, index) {
      return timers.indexOf(timer) === index;
    });
    qualities.timers.forEach(function(timer) {
      var key = timer + '_timer';
      if (!isFinite(Number(qualities[key]))) qualities[key] = 0;
    });
  };

  function colorCovidMentions(root) {
    if (!root || !document.createTreeWalker) return;
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    var nodes = [];
    var textNode;
    while ((textNode = walker.nextNode())) {
      if (!textNode.parentElement.closest('.covid-term') && /COVID[-\s]?19/i.test(textNode.nodeValue)) nodes.push(textNode);
    }
    nodes.forEach(function(node) {
      var fragment = document.createDocumentFragment();
      var pattern = /COVID[-\s]?19/gi;
      var lastIndex = 0;
      var match;
      while ((match = pattern.exec(node.nodeValue))) {
        if (match.index > lastIndex) fragment.appendChild(document.createTextNode(node.nodeValue.slice(lastIndex, match.index)));
        var term = document.createElement('span');
        term.className = 'covid-term';
        term.textContent = match[0];
        fragment.appendChild(term);
        lastIndex = pattern.lastIndex;
      }
      if (lastIndex < node.nodeValue.length) fragment.appendChild(document.createTextNode(node.nodeValue.slice(lastIndex)));
      node.parentNode.replaceChild(fragment, node);
    });
  }

  function colorEuropeanUnionMentions(root) {
    if (!root || !document.createTreeWalker) return;
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    var nodes = [], node;
    while ((node = walker.nextNode())) {
      if (!node.parentElement.closest('.eu-word') && /\bEuropean\s+Union\b/i.test(node.nodeValue)) nodes.push(node);
    }
    nodes.forEach(function(textNode) {
      var source = textNode.nodeValue, pattern = /\b(European)(\s+)(Union)\b/gi, fragment = document.createDocumentFragment();
      var last = 0, match;
      while ((match = pattern.exec(source))) {
        if (match.index > last) fragment.appendChild(document.createTextNode(source.slice(last, match.index)));
        var european = document.createElement('span'); european.className = 'eu-word'; european.style.color = '#003399'; european.textContent = match[1];
        var union = document.createElement('span'); union.className = 'eu-word'; union.style.color = '#FFCC00'; union.textContent = match[3];
        fragment.appendChild(european); fragment.appendChild(document.createTextNode(match[2])); fragment.appendChild(union);
        last = pattern.lastIndex;
      }
      if (last < source.length) fragment.appendChild(document.createTextNode(source.slice(last)));
      textNode.parentNode.replaceChild(fragment, textNode);
    });
  }

  function updateEventContinueLabel(sceneId, root) {
    var labels = {
      '2020': 'Gott stehe uns bei.',
      '2022_russian_invasion': 'Slava Ukraini! Heroyam Slava!'
    };
    var label = labels[sceneId];
    if (!label || !root) return;
    var choices = root.querySelectorAll('ul.choices a');
    for (var i = 0; i < choices.length; i++) {
      if (choices[i].textContent.trim() === 'Continue...') choices[i].textContent = label;
    }
  }

  function ensureSceneTitle(state, root, engine, previousHeadings, previousChildren, sceneChanged) {
    if (!state || !root) return;
    var scene = engine && engine.game && engine.game.scenes[state.sceneId];
    if (state.sceneId === 'root.start') {
      Array.prototype.slice.call(root.querySelectorAll('[data-das-scene-title="root.start"]')).forEach(function(heading) {
        heading.remove();
      });
      return;
    }
    var inlineChoice = engine && engine.__inlineChoiceInProgress;
    var isNewPage = scene && (scene.newPage || (inlineChoice && engine.__inlineSceneWasNewPage));
    if (!isNewPage) {
      if (sceneChanged && !inlineChoice) {
        Array.prototype.slice.call(root.querySelectorAll('[data-das-scene-title]')).forEach(function(heading) {
          heading.remove();
        });
        var transientTitle = Array.prototype.find.call(root.querySelectorAll('h1'), function(heading) {
          return previousHeadings.indexOf(heading) === -1 &&
            scene && typeof scene.title === 'string' && heading.textContent.trim() === scene.title.trim();
        });
        if (transientTitle) transientTitle.remove();
      }
      return;
    }
    var titleHeading = Array.prototype.find.call(root.querySelectorAll('h1'), function(heading) {
      return heading.getAttribute('data-das-scene-title') === state.sceneId;
    });
    if (titleHeading) return;
    if (sceneChanged) {
      var newHeading = Array.prototype.find.call(root.querySelectorAll('h1'), function(heading) {
        return previousHeadings.indexOf(heading) === -1;
      });
      if (newHeading) {
        newHeading.setAttribute('data-das-scene-title', state.sceneId);
        newHeading.classList.add('scene-display-title');
        return;
      }
    }
    var title = scene && scene.title;
    if (typeof title !== 'string' || !title.trim()) {
      title = String(state.sceneId || 'Scene')
        .split(/[._-]+/)
        .filter(Boolean)
        .map(function(part) { return part.charAt(0).toUpperCase() + part.slice(1); })
        .join(' ');
    }
    var heading = document.createElement('h1');
    heading.className = 'scene-display-title';
    heading.setAttribute('data-das-scene-title', state.sceneId);
    heading.textContent = title;
    var firstNewChild = sceneChanged && Array.prototype.find.call(root.children, function(child) {
      return previousChildren.indexOf(child) === -1;
    });
    root.insertBefore(heading, firstNewChild || null);
  }

  function contentText(content) {
    if (Array.isArray(content)) {
      return content.map(contentText).join(' ');
    }
    if (content && typeof content === 'object') {
      return contentText(content.content);
    }
    return content === null || content === undefined ? '' : String(content);
  }

  var lastDisplayedSceneId = null;
  var main = function(dendryUI) {
    ui = dendryUI;
    game = ui.game;
    // At high coalition dissent, make Coalition Negotiations the next
    // Government Affairs draw whenever the card is available.
    var engine = ui.dendryEngine;
    var originalRunActions = engine._runActions;
    if (typeof originalRunActions === 'function' && window.partySystem) {
      engine._runActions = function(actions) {
        var qualities = this.state && this.state.qualities;
        if (qualities) window.partySystem.beginRelationBatch(qualities);
        try { return originalRunActions.apply(this, arguments); }
        finally { if (qualities) window.partySystem.endRelationBatch(qualities); }
      };
    }
    var previousOnAchieve = window.onAchieve;
    window.onAchieve = function(achievementName) {
      var state = engine && engine.state;
      if (state && state.qualities && state.qualities.notification_baseline &&
          window.partySystem && window.partySystem.addNotification) {
        var title = String(achievementName || "Achievement").replace(/[_-]+/g, " ");
        title = title.charAt(0).toUpperCase() + title.slice(1);
        window.partySystem.addNotification(state.qualities, "achievement", "Achievement unlocked: " + title + ".");
      }
      if (typeof previousOnAchieve === "function") previousOnAchieve(achievementName);
    };
    var originalChangeScene = engine.__changeScene;
    engine.__changeScene = function(id) {
      var state = this.state;
      var qualities = state && state.qualities;
      var queue = qualities && qualities.pending_event_queue;
      // Event completion normally goes through root back to main. Send it back
      // to the chooser while this month's already-triggered queue has entries.
      if (qualities && qualities.draining_event_queue && Array.isArray(queue) && queue.length &&
          (id === 'root' || id === 'main' || id === 'main.main_easy')) {
        id = 'post_event.events_choice';
      }
      if (qualities && qualities.draining_event_queue && (!Array.isArray(queue) || !queue.length) &&
          (id === 'main' || id === 'main.main_easy')) {
        qualities.draining_event_queue = 0;
      }
      // Mark a queued event before its Dendry on-arrival action removes itself
      // from the queue.
      if (Array.isArray(queue) && queue.indexOf(id) !== -1) {
        qualities.draining_event_queue = 1;
      }
      var changed = originalChangeScene.call(this, id);
      if (qualities && qualities.modern_scenario === 1 && !qualities.historical_mode &&
          /^(modern_form_|modern_apply_election_coalition)/.test(String(id)) && Array.isArray(qualities.government_parties)) {
        var election = qualities.modern_election_result || {};
        var electedLeader = largestCoalitionParty(qualities.government_parties, election);
        qualities.chancellor = modernLeaderName(electedLeader, qualities);
        qualities.chancellor_party = electedLeader.toUpperCase();
      }
      return changed;
    };
    var originalCompileChoices = engine._compileChoices;
    function monthsUntilNextElection(qualities) {
      var electionTime = Number(qualities.next_election_time);
      var currentTime = Number(qualities.time);
      if (isFinite(electionTime) && electionTime > 0 && isFinite(currentTime)) {
        return electionTime - currentTime;
      }
      var electionYear = Number(qualities.next_election_year);
      var electionMonth = Number(qualities.next_election_month);
      var currentYear = Number(qualities.year);
      var currentMonth = Number(qualities.month);
      if ([electionYear, electionMonth, currentYear, currentMonth].every(isFinite) &&
          electionYear > 0 && electionMonth >= 1 && electionMonth <= 12) {
        return (electionYear - currentYear) * 12 + electionMonth - currentMonth;
      }
      return null;
    }
    engine._compileChoices = function(scene) {
      var qualities = this.state && this.state.qualities || {};
      var queue = qualities.pending_event_queue;
      if (scene && scene.id === 'post_event.events_choice' && qualities.draining_event_queue && Array.isArray(queue)) {
        var queuedChoices = queue.filter(function(id) { return !!this.game.scenes[id]; }, this).map(function(id) {
          var eventScene = this.game.scenes[id];
          return {id: id, order: eventScene.order || 0, priority: eventScene.priority || 1, frequency: null};
        }, this);
        if (!queuedChoices.length) return null;
        var displayData = this.__getChoiceDisplayData(queuedChoices);
        return displayData.numChoosable ? displayData.choices : null;
      }
      var choices = originalCompileChoices.apply(this, arguments);
      if (scene && scene.id === 'main.party' && choices) {
        var monthsRemaining = monthsUntilNextElection(qualities);
        if (monthsRemaining !== null && monthsRemaining > 12) {
          choices = choices.filter(function(choice) { return choice.id !== 'campaigning'; });
        }
      }
      return choices;
    };
    var originalChoose = engine.choose;
    engine.choose = function(choiceIndex) {
      var previousInlineChoice = this.__inlineChoiceInProgress;
      var previousInlineChoiceSourceScene = this.__inlineChoiceSourceScene;
      this.__inlineChoiceInProgress = true;
      this.__inlineChoiceSourceScene = this.state && this.state.sceneId;
      try {
        return originalChoose.apply(this, arguments);
      } finally {
        this.__inlineChoiceInProgress = previousInlineChoice;
        this.__inlineChoiceSourceScene = previousInlineChoiceSourceScene;
      }
    };
    var originalDisplaySceneContent = engine.displaySceneContent;
    engine.displaySceneContent = function(restorePage) {
      var scene = this.getCurrentScene();
      var sceneId = this.state && this.state.sceneId;
      if (!this.__inlineChoiceInProgress ||
          this.__inlineChoiceSourceScene === 'root.start' ||
          this.__inlineChoiceSourceScene === 'root.pre_start' ||
          (sceneId && sceneId.indexOf('library') === 0) ||
          sceneId === 'main' ||
          sceneId === 'main.main_easy' ||
          (crisisSuperEvents && crisisSuperEvents[sceneId])) {
        return originalDisplaySceneContent.apply(this, arguments);
      }
      var previousInlineSceneWasNewPage = this.__inlineSceneWasNewPage;
      this.__inlineSceneWasNewPage = !!(scene && scene.newPage && !restorePage);
      if (!scene || !scene.newPage || restorePage) {
        try {
          return originalDisplaySceneContent.apply(this, arguments);
        } finally {
          this.__inlineSceneWasNewPage = previousInlineSceneWasNewPage;
        }
      }
      var newPage = scene.newPage;
      scene.newPage = false;
      try {
        return originalDisplaySceneContent.apply(this, arguments);
      } finally {
        scene.newPage = newPage;
        this.__inlineSceneWasNewPage = previousInlineSceneWasNewPage;
      }
    };
    var originalDisplayChoices = ui.displayChoices;
    ui.displayChoices = function(choices) {
      if (engine.state && engine.state.sceneId === 'root.start' && Array.isArray(choices)) {
        choices.forEach(function(choice) { delete choice.subtitle; });
        return originalDisplayChoices.call(this, choices);
      }
      if (engine.state && engine.state.sceneId === 'enemies' && Array.isArray(choices)) {
        choices.forEach(function(choice) { delete choice.subtitle; });
        return originalDisplayChoices.call(this, choices);
      }
      return originalDisplayChoices.call(this, choices);
    };
    var originalDrawFromDeck = engine._drawFromDeck;
    engine._drawFromDeck = function(deckId) {
      var qualities = this.state && this.state.qualities || {};
      window.dasSystemEnsureCooldownTimers(qualities);
      var hand = this.state && this.state.currentHands && this.state.currentHands[this.state.sceneId] || [];
      var coalitionScene = this.game.scenes.coalition_affairs;
      var inCoalitionGovernment = (qualities.in_grand_coalition || 0) !== 0 ||
        (qualities.in_weimar_coalition || 0) !== 0 ||
        (qualities.in_popular_front || 0) !== 0;
      var coalitionReady = deckId === 'main.govt' &&
        (qualities.spd_in_government || 0) === 1 &&
        (qualities.coalition_dissent || 0) >= 80 &&
        (qualities.coalition_affairs_timer || 0) <= 0 &&
        inCoalitionGovernment && coalitionScene && coalitionScene.isCard &&
        !hand.some(function(card) { return card.id === 'coalition_affairs'; });
      if (coalitionReady) {
        return { id: 'coalition_affairs', title: coalitionScene.title, canChoose: true };
      }
      // Severe dissent in any SPD faction takes priority on the next
      // Party Affairs draw, while the scene's timer enforces its cooldown.
      var partyDisunityScene = this.game.scenes.party_disunity;
      var partyDisunityReady = deckId === 'main.party' &&
        qualities.modern_scenario === 1 && !qualities.historical_mode &&
        Math.max(Number(qualities.demsocs_dissent) || 0,
          Number(qualities.reformists_dissent) || 0,
          Number(qualities.pragmatists_dissent) || 0) >= 80 &&
        (qualities.party_disunity_timer || 0) <= 0 && partyDisunityScene &&
        partyDisunityScene.isCard &&
        !hand.some(function(card) { return card.id === 'party_disunity'; });
      if (partyDisunityReady) {
        return { id: 'party_disunity', title: partyDisunityScene.title, canChoose: true };
      }
      return originalDrawFromDeck.apply(this, arguments);
    };
    musicVolume = readVolumeSetting('das_system_music_volume', 0.35);
    soundEffectsVolume = readVolumeSetting('das_system_sound_effects_volume', 0.5);
    bindMusicAudio(ui);

    // Loading a save calls setBg with the saved state background after the
    // page callback. Older saves often have no background, so supply the
    // current UI theme at the final point where that empty value is applied.
    var originalSetBg = ui.setBg;
    ui.setBg = function(background) {
      if ((background === null || background === undefined || background === '' || background === 'null') && crisisBackgroundScene) {
        return;
      }
      if (background === null || background === undefined || background === '' || background === 'null') {
        background = this.dark_mode ? 'img/backround_dark.jpg' : 'img/backround_bright.jpg';
      }
      return originalSetBg.call(this, background);
    };

    var originalDisplayContent = ui.displayContent;
    ui.displayContent = function() {
      var state = this.dendryEngine && this.dendryEngine.state;
      var content = document.getElementById('content');
      var previousChildren = content ? Array.prototype.slice.call(content.children) : [];
      var previousHeadings = content ? Array.prototype.slice.call(content.querySelectorAll('h1')) : [];
      var sceneChanged = !!state && state.sceneId !== lastDisplayedSceneId;
      if (state && state.sceneId !== lastDisplayedSceneId && crisisSuperEvents[lastDisplayedSceneId]) {
        window.endCrisisSuperEvent(lastDisplayedSceneId);
      }
      var isSuperEvent = state && crisisSuperEvents[state.sceneId];
      if (!isSuperEvent) {
        var displayResult = originalDisplayContent.apply(this, arguments);
        content = document.getElementById('content');
        ensureSceneTitle(state, content, this.dendryEngine, previousHeadings, previousChildren, sceneChanged);
        updateDebugScenePath(state && state.sceneId);
        if (state) lastDisplayedSceneId = state.sceneId;
        colorEuropeanUnionMentions(content);
        colorEuropeanUnionMentions(document.getElementById('qualities'));
        colorEuropeanUnionMentions(document.getElementById('event_qualities'));
        return displayResult;
      }

      window.startCrisisSuperEvent(state.sceneId);
      content = document.getElementById('content');
      var previousVisibility = content.style.visibility;
      var previousAnimationSetting = this.animate;
      content.style.visibility = 'hidden';
      this.animate = false;
      try {
        var displayResult = originalDisplayContent.apply(this, arguments);
        ensureSceneTitle(state, content, this.dendryEngine, previousHeadings, previousChildren, sceneChanged);
        updateDebugScenePath(state && state.sceneId);
        if (state) lastDisplayedSceneId = state.sceneId;
        colorEuropeanUnionMentions(content);
        colorEuropeanUnionMentions(document.getElementById('qualities'));
        colorEuropeanUnionMentions(document.getElementById('event_qualities'));
        return displayResult;
      } finally {
        this.animate = previousAnimationSetting;
        requestAnimationFrame(function() {
          content.style.visibility = previousVisibility;
        });
      }
    };

    document.addEventListener('click', function(event) {
      var pollingAxisButton = event.target.closest && event.target.closest('[data-polling-axis]');
      if (pollingAxisButton) {
        var pollingSection = pollingAxisButton.closest('.poll-demographics');
        if (pollingSection) {
          var selectedAxis = pollingAxisButton.getAttribute('data-polling-axis');
          window.pollingDemographicAxis = selectedAxis;
          Array.prototype.forEach.call(pollingSection.querySelectorAll('[data-polling-axis]'), function(button) {
            var selected = button === pollingAxisButton;
            button.classList.toggle('active', selected);
            button.setAttribute('aria-selected', String(selected));
            button.tabIndex = selected ? 0 : -1;
          });
          Array.prototype.forEach.call(pollingSection.querySelectorAll('[data-polling-axis-panel]'), function(panel) {
            var selected = panel.getAttribute('data-polling-axis-panel') === selectedAxis;
            panel.hidden = !selected;
            panel.setAttribute('aria-hidden', String(!selected));
          });
        }
      }
      if (!clickAudio) {
        clickAudio = new Audio('music/mouse-click.mp3');
        clickAudio.preload = 'auto';
      }
      if (soundEffectsVolume <= 0) return;
      clickAudio.volume = soundEffectsVolume;
      clickAudio.currentTime = 0;
      var playResult = clickAudio.play();
      if (playResult && playResult.catch) playResult.catch(function() {});
    }, true);

    document.addEventListener('keydown', function(event) {
      if (!event.target.matches || !event.target.matches('[data-polling-axis]')) return;
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      var tabs = Array.prototype.slice.call(event.target.closest('.poll-demographic-tabs').querySelectorAll('[data-polling-axis]'));
      var currentIndex = tabs.indexOf(event.target);
      var offset = event.key === 'ArrowRight' ? 1 : -1;
      var next = tabs[(currentIndex + offset + tabs.length) % tabs.length];
      if (next) {
        event.preventDefault();
        next.focus();
        next.click();
      }
    });

    var content = document.getElementById('content');
    var statsSidebar = document.getElementById('stats_sidebar');
    var eventSidebar = document.getElementById('event_qualities');
    if (window.MutationObserver) {
      var euColorFrame = null;
      function scheduleEuropeanUnionColoring() {
        if (euColorFrame !== null) return;
        euColorFrame = requestAnimationFrame(function() {
          euColorFrame = null;
          colorEuropeanUnionMentions(content);
          colorEuropeanUnionMentions(document.getElementById('qualities'));
          colorEuropeanUnionMentions(eventSidebar);
        });
      }
      var euObserver = new MutationObserver(scheduleEuropeanUnionColoring);
      [content, document.getElementById('qualities'), eventSidebar].forEach(function(target) {
        if (target) euObserver.observe(target, {childList:true, characterData:true, subtree:true});
      });
    }
    var originalContentParent = content && content.parentNode;
    var originalContentNextSibling = content && content.nextSibling;
    var eventsSidebar = document.getElementById('events_sidebar');
    var originalEventsSidebarParent = eventsSidebar && eventsSidebar.parentNode;
    var originalEventsSidebarNextSibling = eventsSidebar && eventsSidebar.nextSibling;
    var mobileGameLayoutActive = false;
    var lastMobileStoryScene = null;
    var mobileGameView = true;
    var mobilePanelView = 'play';
    var mobileGameMedia = window.matchMedia ? window.matchMedia('(max-width: 560px)') : null;

    function setMobilePanelView(view) {
      mobilePanelView = view === true ? 'play' : view === false ? 'status' : view;
      mobileGameView = mobilePanelView === 'play';
      document.body.classList.toggle('mobile-game-view', mobileGameView);
      document.body.classList.toggle('mobile-status-view', mobilePanelView === 'status');
      var activeTabId = mobilePanelView === 'play' ? 'game_view_tab' : activeStatusTabButton();
      var tabButtons = document.querySelectorAll('#stats_sidebar .tab_button');
      for (var i = 0; i < tabButtons.length; i++) {
        tabButtons[i].classList.toggle('active', tabButtons[i].id === activeTabId);
      }
    }
    window.showMobilePanelTab = function(view) {
      if (!mobileGameLayoutActive || !mobileGameMedia || !mobileGameMedia.matches) return;
      if (['play', 'status'].indexOf(view) === -1) return;
      setMobilePanelView(view);
    };

    function activeStatusTabButton() {
      return window.statusTab === 'status.politics' ? 'politics_tab' :
        window.statusTab === 'status.street' ? 'street_tab' :
        window.statusTab === 'status.polls' ? 'poll_tab' :
        window.statusTab === 'status.economy' ? 'economy_tab' : 'main_tab';
    }

    function updateMobileDateSceneTitle(state, enabled) {
      var existingTitle = document.getElementById('mobile-scene-date-title');
      var qualities = state && state.qualities;
      var isMainScene = state && (state.sceneId === 'main' ||
        state.sceneId === 'main.main_easy' || /^root\.\d{4}_main$/.test(state.sceneId));
      if (!enabled || !isMainScene || !qualities) {
        if (existingTitle) existingTitle.remove();
        if (content) {
          var hiddenTitles = content.querySelectorAll('.mobile-date-scene-original');
          for (var i = 0; i < hiddenTitles.length; i++) {
            hiddenTitles[i].classList.remove('mobile-date-scene-original');
          }
        }
        return;
      }
      var monthNames = ['January', 'February', 'March', 'April', 'May', 'June',
        'July', 'August', 'September', 'October', 'November', 'December'];
      var month = monthNames[Number(qualities.month) - 1] || qualities.month_name;
      if (!month || !qualities.year) return;
      if (!existingTitle) {
        existingTitle = document.createElement('h1');
        existingTitle.id = 'mobile-scene-date-title';
        existingTitle.className = 'scene-display-title mobile-scene-date-title';
        content.insertBefore(existingTitle, content.firstChild);
      }
      var dateTitle = month + ' ' + qualities.year;
      if (existingTitle.textContent !== dateTitle) existingTitle.textContent = dateTitle;
      var sceneTitle = content.querySelector('h1.scene-display-title:not(#mobile-scene-date-title)');
      if (sceneTitle) sceneTitle.classList.add('mobile-date-scene-original');
    }

    function syncMobileGameLayout(state) {
      if (!content || !statsSidebar || !state) return;
      var isSpecialScreen = state.sceneId === 'root.pre_start' ||
        state.sceneId === 'root.start' ||
        state.sceneId === 'start_menu' || state.sceneId.indexOf('library') === 0 ||
        !!(crisisSuperEvents && crisisSuperEvents[state.sceneId]);
      var shouldUseMobileLayout = !!(mobileGameMedia && mobileGameMedia.matches && !isSpecialScreen);
      updateMobileDateSceneTitle(state, shouldUseMobileLayout);
      if (shouldUseMobileLayout) {
        if (!mobileGameLayoutActive) {
          statsSidebar.appendChild(content);
          if (eventsSidebar) statsSidebar.appendChild(eventsSidebar);
          mobileGameLayoutActive = true;
          mobileGameView = true;
          mobilePanelView = 'play';
        }
        if (lastMobileStoryScene !== state.sceneId) {
          mobilePanelView = 'play';
          lastMobileStoryScene = state.sceneId;
        }
        setMobilePanelView(mobilePanelView);
      } else {
        if (mobileGameLayoutActive && originalContentParent) {
          originalContentParent.insertBefore(content,
            originalContentNextSibling && originalContentNextSibling.parentNode === originalContentParent ? originalContentNextSibling : null);
        }
        if (eventsSidebar && originalEventsSidebarParent) {
          originalEventsSidebarParent.insertBefore(eventsSidebar,
            originalEventsSidebarNextSibling && originalEventsSidebarNextSibling.parentNode === originalEventsSidebarParent
              ? originalEventsSidebarNextSibling : null);
        }
        mobileGameLayoutActive = false;
        lastMobileStoryScene = null;
        document.body.classList.remove('mobile-game-view', 'mobile-status-view');
        mobilePanelView = 'status';
        var tabButtons = document.querySelectorAll('#stats_sidebar .tab_button');
        for (var i = 0; i < tabButtons.length; i++) {
          tabButtons[i].classList.toggle('active', tabButtons[i].id === activeStatusTabButton());
        }
      }
    }

    function updateSceneClasses() {
      var state = ui.dendryEngine && ui.dendryEngine.state;
      if (!content || !state) return;
      var isBeforeScenario = state.sceneId === 'root.pre_start' ||
        state.sceneId === 'root.start' ||
        state.sceneId === 'root.start_menu' || state.sceneId === 'root.start_menu_2' ||
        state.sceneId === 'custom_difficulty';
      document.body.classList.toggle('game-not-begun', isBeforeScenario);
      var isPreAlphaScreen = state.sceneId === 'root.pre_start';
      document.body.classList.toggle('pre-alpha-screen', isPreAlphaScreen);
      content.classList.toggle('pre-alpha-screen', isPreAlphaScreen);
      content.classList.toggle('startup-screen',
        state.sceneId === 'root.start' || state.sceneId === 'start_menu');
      var isLibrary = state.sceneId.startsWith('library');
      content.classList.toggle('library-screen', isLibrary);
      content.classList.toggle('library-home', state.sceneId === 'library.menu');
      content.classList.toggle('library-section',
        state.sceneId.startsWith('library.section.') || state.sceneId.startsWith('library.modern.section.'));
      document.body.classList.toggle('library-open', isLibrary);
      syncMobileGameLayout(state);
    }
    if (content && window.MutationObserver) {
      var contentUpdateFrame = null;
      var contentObserver = new MutationObserver(function() {
        if (contentUpdateFrame !== null) return;
        contentUpdateFrame = requestAnimationFrame(function() {
          contentUpdateFrame = null;
          colorCovidMentions(content);
          var state = ui.dendryEngine && ui.dendryEngine.state;
          updateSceneClasses();
          if (state && state.sceneId === 'modern_federal_election') {
            var choices = content.querySelector('ul.choices');
            if (choices) choices.remove();
          }
          if (state) updateEventContinueLabel(state.sceneId, content);
        });
      });
      contentObserver.observe(content, { childList: true, subtree: true });
    }
    window.addEventListener('resize', function() {
      var state = ui.dendryEngine && ui.dendryEngine.state;
      if (state) updateSceneClasses();
    });
    updateSceneClasses();

    // Add your custom code here.
  };

  var crisisAudioSnapshot = null;
  var crisisAudioScene = null;
  var crisisAudioFadeTimer = null;
  var crisisAudioGestureHandler = null;
  var crisisAudioObjectURL = null;
  var crisisBackgroundScene = null;
  var musicVolume = 0.35;
  var soundEffectsVolume = 0.5;
  var clickAudio = null;
  var nativeVolume = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'volume');
  var crisisSuperEvents = {
    '2020': { className: 'super-event-covid', background: 'img/Covid.png', audio: 'music/covid-super-event.mp3' },
    '2022_russian_invasion': { className: 'super-event-ukraine', background: 'img/UkraineWar.png', audio: 'music/ukraine-super-event.ogg' },
    '2025_iran_attack': { className: 'super-event-iran', background: 'img/International Relations.jpg' }
  };

  function readVolumeSetting(key, fallback) {
    try {
      var storedValue = localStorage.getItem(key);
      if (storedValue === null || storedValue.trim() === '') return fallback;
      var value = Number(storedValue);
      return isFinite(value) ? Math.max(0, Math.min(1, value)) : fallback;
    } catch (error) {
      return fallback;
    }
  }

  function saveVolumeSetting(key, value) {
    try { localStorage.setItem(key, String(value)); } catch (error) {}
  }

  function getUtilityLinksLocation() {
    try { return localStorage.getItem('das_system_utility_links_location') === 'legacy' ? 'legacy' : 'mod'; }
    catch (error) { return 'mod'; }
  }

  function isDebugModeEnabled() {
    try { return localStorage.getItem('das_system_debug_mode') === '1'; }
    catch (error) { return false; }
  }

  function updateDebugScenePath(sceneId) {
    var display = document.getElementById('debug_scene_path');
    if (!display) return;
    var enabled = isDebugModeEnabled();
    var checkbox = document.getElementById('debug_mode');
    if (checkbox) checkbox.checked = enabled;
    display.hidden = !enabled;
    if (!enabled) return;

    var paths = window.sceneSourcePaths || {};
    var matchingIds = Object.keys(paths).filter(function(sourceId) {
      return sceneId === sourceId || String(sceneId).indexOf(sourceId + '.') === 0;
    }).sort(function(a, b) { return b.length - a.length; });
    display.textContent = matchingIds.length
      ? String(sceneId) + ' — ' + paths[matchingIds[0]]
      : String(sceneId) + ' — source file not found';
  }

  window.setDebugMode = function(enabled) {
    saveVolumeSetting('das_system_debug_mode', enabled ? '1' : '0');
    var state = window.dendryUI && window.dendryUI.dendryEngine &&
      window.dendryUI.dendryEngine.state;
    updateDebugScenePath(state && state.sceneId);
  };

  function applyUtilityLinksLocation(location) {
    var legacy = location === 'legacy';
    document.body.classList.toggle('utility-links-legacy', legacy);
    var legacyOption = document.getElementById('utility_location_legacy');
    var modOption = document.getElementById('utility_location_mod');
    if (legacyOption) legacyOption.checked = legacy;
    if (modOption) modOption.checked = !legacy;
  }

  window.setUtilityLinksLocation = function(location) {
    location = location === 'legacy' ? 'legacy' : 'mod';
    saveVolumeSetting('das_system_utility_links_location', location);
    applyUtilityLinksLocation(location);
  };

  function bindMusicVolume(audio) {
    if (!audio || audio._dasSystemMusicVolumeBound || !nativeVolume) return;
    var desiredVolume = audio.volume;
    Object.defineProperty(audio, 'volume', {
      configurable: true,
      get: function() { return desiredVolume; },
      set: function(value) {
        desiredVolume = Math.max(0, Math.min(1, Number(value) || 0));
        nativeVolume.set.call(this, desiredVolume * musicVolume);
      }
    });
    audio._dasSystemMusicVolumeBound = true;
    audio.volume = desiredVolume;
  }

  function bindMusicAudio(activeUI) {
    if (!activeUI || activeUI._dasSystemAudioBound) return;
    var originalAudio = activeUI.audio;
    activeUI.audio = function() {
      var result = originalAudio.apply(this, arguments);
      bindMusicVolume(this.currentAudio);
      return result;
    };
    activeUI._dasSystemAudioBound = true;
  }

  function setCrisisBackground(sceneId, background) {
    var activeUI = window.dendryUI;
    if (!activeUI || activeUI.disable_bg || typeof activeUI.setBg !== 'function') return;
    crisisBackgroundScene = sceneId;
    var animateBg = activeUI.animate_bg;
    var fadeOutTime = activeUI.bg_fade_out_time;
    var fadeInTime = activeUI.bg_fade_in_time;
    activeUI.animate_bg = true;
    activeUI.bg_fade_out_time = 2200;
    activeUI.bg_fade_in_time = 1600;
    activeUI.setBg(background);
    activeUI.animate_bg = animateBg;
    activeUI.bg_fade_out_time = fadeOutTime;
    activeUI.bg_fade_in_time = fadeInTime;
  }

  function restoreCrisisBackground() {
    if (!crisisBackgroundScene) return;
    crisisBackgroundScene = null;
    var activeUI = window.dendryUI;
    if (!activeUI || activeUI.disable_bg || typeof activeUI.setBg !== 'function') return;
    var animateBg = activeUI.animate_bg;
    var fadeOutTime = activeUI.bg_fade_out_time;
    var fadeInTime = activeUI.bg_fade_in_time;
    activeUI.animate_bg = true;
    activeUI.bg_fade_out_time = 3000;
    activeUI.bg_fade_in_time = 2000;
    applyThemeBackground();
    activeUI.animate_bg = animateBg;
    activeUI.bg_fade_out_time = fadeOutTime;
    activeUI.bg_fade_in_time = fadeInTime;
  }

  window.endCrisisSuperEvent = function(sceneId) {
    var eventDetails = crisisSuperEvents[sceneId];
    if (!eventDetails || !document.body.classList.contains(eventDetails.className)) return;
    document.body.classList.remove('super-event-covid', 'super-event-ukraine', 'super-event-iran');
    if (crisisBackgroundScene === sceneId) restoreCrisisBackground();
    if (crisisAudioSnapshot) stopCrisisAudio();
  };

  function fadeAudio(audio, from, to, duration, done) {
    if (!audio) { if (done) done(); return; }
    if (crisisAudioFadeTimer) cancelAnimationFrame(crisisAudioFadeTimer);
    var started = Date.now();
    function step() {
      var progress = Math.min(1, (Date.now() - started) / duration);
      audio.volume = Math.max(0, Math.min(1, from + (to - from) * progress));
      if (progress < 1) crisisAudioFadeTimer = requestAnimationFrame(step);
      else { crisisAudioFadeTimer = null; if (done) done(); }
    }
    step();
  }

  function startCrisisAudio(sceneId, track) {
    var activeUI = window.dendryUI;
    if (!activeUI || activeUI.disable_audio) return;
    var audio = activeUI.currentAudio;
    if (!audio) {
      audio = new Audio();
      activeUI.currentAudio = audio;
    }
    bindMusicVolume(audio);
    if (!crisisAudioSnapshot) {
      crisisAudioSnapshot = {
        src: audio.src || null,
        url: activeUI.currentAudioURL,
        volume: audio.volume,
        loop: audio.loop,
        wasPlaying: !audio.paused
      };
    }
    crisisAudioScene = sceneId;
    if (crisisAudioFadeTimer) {
      cancelAnimationFrame(crisisAudioFadeTimer);
      crisisAudioFadeTimer = null;
    }
    audio.pause();
    activeUI.currentAudioURL = track;
    audio.loop = true;
    audio.volume = 0;
    function fadeInAfterPlayback() {
      if (crisisAudioScene === sceneId) fadeAudio(audio, audio.volume, 1, 1600);
    }
    function reportPlaybackFailure(error) {
      if (error && error.name === 'NotAllowedError' && crisisAudioScene === sceneId) {
        console.warn('Crisis music is waiting for a user interaction before playback.');
        crisisAudioGestureHandler = function() {
          document.removeEventListener('pointerdown', crisisAudioGestureHandler, true);
          document.removeEventListener('keydown', crisisAudioGestureHandler, true);
          crisisAudioGestureHandler = null;
          if (crisisAudioScene !== sceneId) return;
          var retryResult = audio.play();
          if (retryResult && retryResult.then) {
            retryResult.then(fadeInAfterPlayback).catch(function(retryError) {
              console.error('Unable to play crisis music:', retryError);
            });
          } else {
            fadeInAfterPlayback();
          }
        };
        document.addEventListener('pointerdown', crisisAudioGestureHandler, true);
        document.addEventListener('keydown', crisisAudioGestureHandler, true);
      } else {
        console.error('Unable to play crisis music:', error);
      }
    }
    fetch(new URL(track, window.location.href).href).then(function(response) {
      if (!response.ok && response.status !== 0) {
        throw new Error('Unable to load crisis music (' + response.status + ').');
      }
      return response.blob();
    }).then(function(blob) {
      var objectURL = URL.createObjectURL(blob);
      if (crisisAudioScene !== sceneId) {
        URL.revokeObjectURL(objectURL);
        return;
      }
      crisisAudioObjectURL = objectURL;
      audio.src = objectURL;
      audio.load();
      try {
        var playResult = audio.play();
        if (playResult && playResult.then) {
          playResult.then(fadeInAfterPlayback).catch(reportPlaybackFailure);
        } else {
          fadeInAfterPlayback();
        }
      } catch (error) {
        reportPlaybackFailure(error);
      }
    }).catch(function(error) {
      if (crisisAudioScene === sceneId) reportPlaybackFailure(error);
    });
  }

  window.startCrisisSuperEvent = function(sceneId) {
    var eventDetails = crisisSuperEvents[sceneId];
    if (!eventDetails) return;
    document.body.classList.remove('super-event-covid', 'super-event-ukraine', 'super-event-iran');
    document.body.classList.add(eventDetails.className);
    if (crisisBackgroundScene !== sceneId) setCrisisBackground(sceneId, eventDetails.background);
    if (eventDetails.audio && crisisAudioScene !== sceneId) startCrisisAudio(sceneId, eventDetails.audio);
  };

  function stopCrisisAudio() {
    var activeUI = window.dendryUI;
    if (!crisisAudioSnapshot || !activeUI || !activeUI.currentAudio) return;
    var audio = activeUI.currentAudio;
    var previous = crisisAudioSnapshot;
    var objectURL = crisisAudioObjectURL;
    crisisAudioSnapshot = null;
    crisisAudioScene = null;
    crisisAudioObjectURL = null;
    if (crisisAudioGestureHandler) {
      document.removeEventListener('pointerdown', crisisAudioGestureHandler, true);
      document.removeEventListener('keydown', crisisAudioGestureHandler, true);
      crisisAudioGestureHandler = null;
    }
    fadeAudio(audio, audio.volume, 0, 3000, function() {
      if (previous.src) audio.src = previous.src;
      else {
        audio.pause();
        audio.removeAttribute('src');
        audio.load();
      }
      activeUI.currentAudioURL = previous.url || null;
      audio.loop = previous.loop;
      if (objectURL) URL.revokeObjectURL(objectURL);
      if (previous.wasPlaying && !activeUI.disable_audio) {
        audio.volume = 0;
        var playResult = audio.play();
        if (playResult && playResult.catch) playResult.catch(function() {});
        fadeAudio(audio, 0, previous.volume, 1600);
      } else {
        audio.pause();
        audio.volume = previous.volume;
        if (!previous.src && activeUI.currentAudio === audio) activeUI.currentAudio = null;
      }
    });
  }

  var TITLE = "Social Democracy: An Alternate History" + '_' + "Autumn Chen";

  // The url is a link to game.json
  window.loadMod = function(url) {
      ui.loadGame(url);
  };

  window.showStats = function() {
    if (window.dendryUI.dendryEngine.state.sceneId.startsWith('library')) {
        window.dendryUI.dendryEngine.goToScene('backSpecialScene');
    } else {
        window.dendryUI.dendryEngine.goToScene('library');
    }
  };

  window.showMods = function() {
    window.hideOptions();
    if (window.dendryUI.dendryEngine.state.sceneId.startsWith('mod_loader')) {
        window.dendryUI.dendryEngine.goToScene('backSpecialScene');
    } else {
        window.dendryUI.dendryEngine.goToScene('mod_loader');
    }
  };
  
  window.showOptions = function() {
      var save_element = document.getElementById('options');
      window.populateOptions();
      save_element.style.display = "block";
      if (!save_element.onclick) {
          save_element.onclick = function(evt) {
              var target = evt.target;
              var save_element = document.getElementById('options');
              if (target == save_element) {
                  window.hideOptions();
              }
          };
      }
  };

  window.hideOptions = function() {
      var save_element = document.getElementById('options');
      save_element.style.display = "none";
  };

  window.disableBg = function() {
      window.dendryUI.disable_bg = true;
      window.dendryUI.setBg('none');
      window.dendryUI.saveSettings();
  };

  window.enableBg = function() {
      window.dendryUI.disable_bg = false;
      applyThemeBackground();
      window.dendryUI.saveSettings();
  };

  window.disableAnimate = function() {
      window.dendryUI.animate = false;
      window.dendryUI.saveSettings();
  };

  window.enableAnimate = function() {
      window.dendryUI.animate = true;
      window.dendryUI.saveSettings();
  };

  window.disableAnimateBg = function() {
      window.dendryUI.animate_bg = false;
      window.dendryUI.saveSettings();
  };

  window.enableAnimateBg = function() {
      window.dendryUI.animate_bg = true;
      window.dendryUI.saveSettings();
  };

  window.disableAudio = function() {
      window.dendryUI.toggle_audio(false);
      window.dendryUI.saveSettings();
  };

  window.enableAudio = function() {
      window.dendryUI.toggle_audio(true);
      window.dendryUI.saveSettings();
  };

  window.enableImages = function() {
      window.dendryUI.show_portraits = true;
      window.dendryUI.saveSettings();
  };

  window.disableImages = function() {
      window.dendryUI.show_portraits = false;
      window.dendryUI.saveSettings();
  };

  window.enableLightMode = function() {
      window.dendryUI.dark_mode = false;
      document.body.classList.remove('dark-mode');
      applyThemeBackground();
      window.dendryUI.saveSettings();
  };

  window.enableDarkMode = function() {
      window.dendryUI.dark_mode = true;
      document.body.classList.add('dark-mode');
      applyThemeBackground();
      window.dendryUI.saveSettings();
  };

  function applyThemeBackground() {
    var activeUI = ui || window.dendryUI;
    if (!activeUI || activeUI.disable_bg || typeof activeUI.setBg !== 'function') return;
    var stateBackground = activeUI.dendryEngine && activeUI.dendryEngine.state
      ? activeUI.dendryEngine.state.bg
      : null;
    var themeBackground = activeUI.dark_mode
      ? 'img/backround_dark.jpg'
      : 'img/backround_bright.jpg';
    // Keep the event's cinematic backdrop while its scene is active, even
    // when the player changes the interface color theme.
    if (crisisBackgroundScene) return;
    activeUI.setBg(stateBackground || themeBackground);
  }

  // Populates the checkboxes in the options view
  window.populateOptions = function() {
    var disable_bg = window.dendryUI.disable_bg;
    var animate = window.dendryUI.animate;
    var disable_audio = window.dendryUI.disable_audio;
    var show_portraits = window.dendryUI.show_portraits;
    applyUtilityLinksLocation(getUtilityLinksLocation());
    $('#debug_mode').prop('checked', isDebugModeEnabled());

    if (disable_bg) {
        $('#backgrounds_no')[0].checked = true;
    } else {
        $('#backgrounds_yes')[0].checked = true;
    }
    if (animate) {
        $('#animate_yes')[0].checked = true;
    } else {
        $('#animate_no')[0].checked = true;
    }
    if (disable_audio) {
        $('#audio_no')[0].checked = true;
    } else {
        $('#audio_yes')[0].checked = true;
    }
    if (show_portraits) {
        $('#images_yes')[0].checked = true;
    } else {
        $('#images_no')[0].checked = true;
    }
    if (window.dendryUI.dark_mode) {
        $('#dark_mode')[0].checked = true;
    } else {
        $('#light_mode')[0].checked = true;
    }
    $('#music_volume').val(musicVolume);
    $('#music_volume_value').text(Math.round(musicVolume * 100) + '%');
    $('#sound_effects_volume').val(soundEffectsVolume);
    $('#sound_effects_volume_value').text(Math.round(soundEffectsVolume * 100) + '%');
  };

  window.setMusicVolume = function(value) {
    musicVolume = Math.max(0, Math.min(1, Number(value) || 0));
    saveVolumeSetting('das_system_music_volume', musicVolume);
    bindMusicVolume(window.dendryUI && window.dendryUI.currentAudio);
    if (window.dendryUI && window.dendryUI.currentAudio) {
      window.dendryUI.currentAudio.volume = window.dendryUI.currentAudio.volume;
    }
    $('#music_volume_value').text(Math.round(musicVolume * 100) + '%');
  };

  window.setSoundEffectsVolume = function(value) {
    soundEffectsVolume = Math.max(0, Math.min(1, Number(value) || 0));
    saveVolumeSetting('das_system_sound_effects_volume', soundEffectsVolume);
    $('#sound_effects_volume_value').text(Math.round(soundEffectsVolume * 100) + '%');
  };

  // This function allows you to modify the text before it's displayed.
  window.displayText = function(text) {
      var value = String(text);
      if (/<\/?(?:svg|table|thead|tbody|tr|th|td|div|span|br|input|select|option|rect|text|g|circle|line|path|polyline|polygon)\b/i.test(value)) {
          var template = document.createElement('template');
          template.innerHTML = value;
          var allowedTags = {
              svg: true, table: true, thead: true, tbody: true, tr: true, th: true,
              td: true, div: true, span: true, br: true, input: true, select: true,
              option: true, rect: true, text: true, g: true, circle: true,
              line: true, path: true, polyline: true, polygon: true
          };
          var allowedAttributes = {
              id: true, 'class': true, title: true, type: true, name: true, value: true,
              min: true, max: true, selected: true, width: true, height: true,
              viewbox: true, xmlns: true, fill: true, stroke: true, 'stroke-width': true,
              x: true, y: true, cx: true, cy: true, r: true, d: true, transform: true,
              points: true, 'text-anchor': true, 'font-size': true, role: true,
              'aria-label': true, style: true
          };
          Array.prototype.slice.call(template.content.querySelectorAll('*')).forEach(function(element) {
              if (!allowedTags[element.tagName.toLowerCase()]) {
                  element.parentNode.replaceChild(document.createTextNode(element.textContent), element);
                  return;
              }
              Array.prototype.slice.call(element.attributes).forEach(function(attribute) {
                  var name = attribute.name.toLowerCase();
                  if (!allowedAttributes[name] ||
                      (name === 'style' && /(?:url\s*\(|expression|@import|javascript:)/i.test(attribute.value))) {
                      element.removeAttribute(attribute.name);
                  }
              });
          });
          var walker = document.createTreeWalker(template.content, NodeFilter.SHOW_TEXT);
          var textNodes = [], textNode;
          while ((textNode = walker.nextNode())) textNodes.push(textNode);
          textNodes.forEach(function(node) {
              var rendered = window.partySystem ? window.partySystem.colorizeText(node.nodeValue) :
                  node.nodeValue.replace(/[&<>"']/g, function(character) {
                      return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[character];
                  });
              if (rendered !== node.nodeValue) {
                  var replacement = document.createElement('template');
                  replacement.innerHTML = rendered;
                  node.parentNode.replaceChild(replacement.content, node);
              }
          });
          return template.innerHTML;
      }
      return window.partySystem ? window.partySystem.colorizeText(value) : value;
  };

  // This function allows you to do something in response to signals.
  window.handleSignal = function(signal, event, scene_id) {
  };
  
  // This function runs on a new page. Right now, this auto-saves.
  window.onNewPage = function() {
    var engine = window.dendryUI.dendryEngine;
    var state = engine.state;
    var scene = state.sceneId;
    // Save loads can restore a scene without restoring the UI's theme backdrop.
    // Reapply it on every page change; the helper preserves crisis artwork and
    // selects the correct light or dark background.
    applyThemeBackground();
    if (scene === 'post_event' && state.qualities && window.electionSystem &&
        state.qualities.modern_scenario === 1 && !state.qualities.historical_mode) {
      window.electionSystem.updateRightWingAgitation(state.qualities);
    }
    var qualities = state.qualities || {};
    var queue = qualities.pending_event_queue;
    if (Array.isArray(queue)) {
      var removedQueuedEvent = false;
      var queuedEventIndex = queue.indexOf(scene);
      while (queuedEventIndex !== -1) {
        queue.splice(queuedEventIndex, 1);
        removedQueuedEvent = true;
        queuedEventIndex = queue.indexOf(scene);
      }
      if (removedQueuedEvent) {
        // Once the player has chosen an event, keep draining the other events
        // captured for this month after that event's choices are resolved.
        qualities.draining_event_queue = 1;
      }
    }
    updateEventContinueLabel(scene, document.getElementById('content'));
    var eventDetails = crisisSuperEvents[scene];
    if (eventDetails) {
      window.startCrisisSuperEvent(scene);
    } else {
      restoreCrisisBackground();
      if (crisisAudioSnapshot) stopCrisisAudio();
    }
    // Resolve every event saved at this monthly checkpoint before normal play.
    // Reopening the #event chooser can lose cards after the first card has
    // been played, so advance directly through the stored scene IDs.
    var isMainScene = scene === 'main' || scene === 'main.main_easy';
    var isEventChooser = scene === 'post_event.events_choice';
    if ((isMainScene || (isEventChooser && qualities.draining_event_queue)) && Array.isArray(queue) && queue.length) {
      while (queue.length) {
        var nextQueuedEvent = queue[0];
        // A stale saved queue can contain an event already completed before
        // the save. Do not replay the one-time BSW polling card in that case.
        if (nextQueuedEvent === 'bsw_poll_surge' && Number(qualities.bsw_polling_rise_done) === 1) {
          while (queue.indexOf(nextQueuedEvent) !== -1) queue.splice(queue.indexOf(nextQueuedEvent), 1);
          continue;
        }
        if (engine.game.scenes[nextQueuedEvent]) {
          engine.goToScene(nextQueuedEvent);
          return;
        }
        // Drop stale IDs safely so they cannot block the rest of the queue.
        queue.shift();
      }
    }
    if (isEventChooser && (!Array.isArray(queue) || !queue.length)) {
      if (state.qualities) state.qualities.draining_event_queue = 0;
      // Older saves can reopen the chooser after its queue has already been
      // consumed. Escape the empty chooser instead of showing only Root.
      engine.goToScene(root);
      return;
    }
    if (scene != 'root' && !window.justLoaded) {
        window.dendryUI.autosave();
    }
    if (window.justLoaded) {
        window.justLoaded = false;
    }
  };

  function coalitionSeatShare(result, partyIds) {
    var seats = result && result.seats || {};
    var coalitionSeats = partyIds.reduce(function(total, id) { return total + (Number(seats[id]) || 0); }, 0);
    var total = Number(result && result.seatTotal) || 0;
    return { seats: coalitionSeats, percent: total ? 100 * coalitionSeats / total : 0 };
  }

  function spdFactionStrength(qualities, faction) {
    var tracks = {
      parlamentarische_linke: [['demsocs_strength', 1]],
      seeheimer_kreis: [['pragmatists_strength', 1]],
      netzwerk_berlin: [['reformists_strength', 1]]
    };
    var allTracks = tracks.parlamentarische_linke.concat(tracks.seeheimer_kreis, tracks.netzwerk_berlin);
    function strength(items) {
      return items.reduce(function(total, item) { return total + Math.max(0, Number(qualities[item[0]]) || 0) * item[1]; }, 0);
    }
    var total = strength(allTracks);
    return total ? 100 * strength(tracks[faction]) / total : 0;
  }

  function coalitionHasInternalSupport(qualities, option) {
    if (!option.spd) return true;
    if (option.parts.indexOf('fdp') !== -1 && spdFactionStrength(qualities, 'seeheimer_kreis') < 35) return false;
    return true;
  }

  var modernMinistries = [
    ['foreign','Foreign Affairs'], ['interior','Interior Affairs'], ['justice','Justice Affairs'],
    ['labor','Labour and Social Affairs'], ['economic','Economic Affairs'], ['finance','Finance Affairs'],
    ['health','Health Affairs'], ['environment','Climate, Energy and Transportation'], ['defense','Defence Affairs'],
    ['education','Education and Research Affairs']
  ];
  var modernPartyLabels = {spd:'SPD',cdu:'CDU',csu:'CSU',ucd:'UCD',greens:'Greens',fdp:'FDP',die_linke:'Die Linke',afd:'AfD'};
  function largestCoalitionParty(parts, result) {
    var seats = result && result.seats || {};
    var candidates = (parts || []).filter(function(id) { return id !== 'csu' || parts.indexOf('cdu') === -1; });
    if (parts.indexOf('cdu') !== -1 && parts.indexOf('csu') !== -1) candidates = candidates.filter(function(id) { return id !== 'csu'; });
    return candidates.sort(function(a, b) {
      var aSeats = a === 'cdu' && parts.indexOf('csu') !== -1 ? (Number(seats.cdu) || 0) + (Number(seats.csu) || 0) : Number(seats[a]) || 0;
      var bSeats = b === 'cdu' && parts.indexOf('csu') !== -1 ? (Number(seats.cdu) || 0) + (Number(seats.csu) || 0) : Number(seats[b]) || 0;
      return bSeats - aSeats;
    })[0] || 'spd';
  }
  function modernLeaderName(id, qualities) {
    if (id === 'cdu' || id === 'ucd') return (qualities && qualities.cdu_chancellor_candidate) || 'Angela Merkel';
    return {spd:'Olaf Scholz',csu:'Markus Söder',greens:'Annalena Baerbock',fdp:'Christian Lindner',die_linke:'Janine Wissler',afd:'Alice Weidel'}[id] || modernPartyLabels[id] || id;
  }

  function ministryCost(item, coalition) {
    return (item[0] === 'environment' && coalition.parts.indexOf('greens') !== -1) ||
      (item[0] === 'finance' && coalition.parts.indexOf('fdp') !== -1) ? 2 : 1;
  }

  function updateModernCabinet(qualities, coalition, result, spdChoices) {
    if (coalition.parts.indexOf('spd') !== -1 && coalition.parts.indexOf('fdp') !== -1) {
      qualities.demsocs_dissent = (Number(qualities.demsocs_dissent) || 0) + 20;
    }
    if (coalition.parts.indexOf('afd') !== -1) {
      qualities.left_wing_militancy = Math.min(100, (Number(qualities.left_wing_militancy) || 0) + 20);
    }
    var orderedParties = coalition.parts.slice().sort(function(a, b) {
      return (Number(result.seats[b]) || 0) - (Number(result.seats[a]) || 0);
    });
    var partnerIds = coalition.parts.filter(function(id) { return id !== 'spd'; });
    if (qualities.union_alliance_active !== 0 && !qualities.union_unified && partnerIds.indexOf('cdu') !== -1 && partnerIds.indexOf('csu') !== -1) {
      partnerIds = partnerIds.filter(function(id) { return id !== 'csu'; });
    }
    var fallback = orderedParties.filter(function(id) { return id !== 'spd'; })[0] || orderedParties[0] || coalition.chancellorParty.toLowerCase();
    var portfolioFields = {foreign:'foreign',interior:'interior',justice:'justice',labor:'labor',economic:'economic',finance:'finance',health:'health',environment:'environment',defense:'defense',education:'education'};
    var holders = {};
    (spdChoices || []).forEach(function(key) { holders[key] = 'spd'; });
    partnerIds.forEach(function(id) {
      var claimedMinistry = id === 'greens' ? 'environment' : id === 'fdp' ? 'finance' : null;
      if (claimedMinistry && !holders[claimedMinistry]) holders[claimedMinistry] = id;
    });
    partnerIds.forEach(function(id) {
      if (modernMinistries.some(function(item) { return holders[item[0]] === id; })) return;
      var available = modernMinistries.filter(function(item) { return !holders[item[0]]; })[0];
      if (available) holders[available[0]] = id;
    });
    modernMinistries.forEach(function(item) {
      var role = portfolioFields[item[0]];
      var claim = item[0] === 'environment' ? 'greens' : item[0] === 'finance' ? 'fdp' : null;
      var holder = holders[item[0]] || (claim && coalition.parts.indexOf(claim) !== -1 ? claim : fallback);
      var label = modernPartyLabels[holder] || holder.toUpperCase();
      qualities[role + '_minister_party'] = holder;
      qualities[role + '_minister'] = label + ' minister';
    });
  }

  function renderModernElectionControls(gameState, content, preserveChart) {
    if (!gameState || gameState.sceneId !== 'modern_federal_election' || !content) return;
    var old = document.getElementById('modern-election-controls');
    if (old) old.remove();
    var choiceList = content.querySelector('ul.choices');
    if (choiceList) choiceList.remove();
    var qualities = gameState.qualities || {};
    var result = qualities.modern_election_result;
    if (!result || !result.seats) return;

    var controls = document.createElement('section');
    controls.id = 'modern-election-controls';
    controls.className = 'modern-election-controls';
    var electionLayout = document.getElementById('modern-election-layout');
    var parliamentPanel = document.getElementById('main-election-parliament');
    if (!electionLayout) {
      electionLayout = document.createElement('div');
      electionLayout.id = 'modern-election-layout';
      electionLayout.className = 'modern-election-layout';
      if (parliamentPanel && parliamentPanel.parentNode) {
        parliamentPanel.parentNode.insertBefore(electionLayout, parliamentPanel);
        electionLayout.appendChild(parliamentPanel);
      } else {
        content.appendChild(electionLayout);
      }
    } else if (parliamentPanel && parliamentPanel.parentNode !== electionLayout) {
      electionLayout.insertBefore(parliamentPanel, electionLayout.firstChild);
    }
    var majority = Math.floor((Number(result.seatTotal) || 0) / 2) + 1;
    var isNoSpd = !!qualities.show_non_spd_coalitions;
    var mode = qualities.modern_election_flow || 'coalitions';
    var coalitionOptions = [
      { id:'grand', name:'Grand Coalition', parts:['spd','cdu','csu'], spd:true, chancellor:'Angela Merkel', chancellorParty:'CDU' },
      { id:'deutschland', name:'Deutschland Coalition', parts:['cdu','csu','spd','fdp'], spd:true, chancellor:'Angela Merkel', chancellorParty:'CDU' },
      { id:'kenya', name:'Kenya Coalition', parts:['cdu','csu','spd','greens'], spd:true, chancellor:'Angela Merkel', chancellorParty:'CDU' },
      { id:'great_centrist', name:'Great Centrist Coalition', parts:['spd','cdu','csu','greens','fdp'], spd:true, minUrgency:3, chancellor:'Olaf Scholz', chancellorParty:'SPD' },
      { id:'traffic', name:'Traffic Light Coalition', parts:['spd','greens','fdp'], spd:true, chancellor:'Olaf Scholz', chancellorParty:'SPD' },
      { id:'spd_greens', name:'Red-Green Coalition', parts:['spd','greens'], spd:true, chancellor:'Olaf Scholz', chancellorParty:'SPD' },
      { id:'spd_linke', name:'Red–Pink Coalition', parts:['spd','die_linke'], spd:true, chancellor:'Olaf Scholz', chancellorParty:'SPD' },
      { id:'left', name:'Leftist Coalition', parts:['spd','greens','die_linke'], spd:true, warning:'Relations with the CDU/CSU and FDP will suffer severely.', chancellor:'Olaf Scholz', chancellorParty:'SPD' },
      { id:'spd_majority', name:'SPD Majority Government', parts:['spd'], spd:true, spdMajority:true, chancellor:'Olaf Scholz', chancellorParty:'SPD' },
      { id:'minority', name:'SPD-Led Minority Government', parts:['spd'], spd:true, minority:true, chancellor:'Olaf Scholz', chancellorParty:'SPD' },
      { id:'kenya_nospd', name:'CDU/CSU–Greens Coalition', parts:['cdu','csu','greens'], spd:false, chancellor:'Angela Merkel', chancellorParty:'CDU' },
      { id:'jamaica', name:'Jamaica Coalition', parts:['cdu','csu','greens','fdp'], spd:false, chancellor:'Angela Merkel', chancellorParty:'CDU' },
      { id:'right', name:'Right Coalition', parts:['cdu','csu','afd'], spd:false, chancellor:'Angela Merkel', chancellorParty:'CDU' },
      { id:'bourgeoisie', name:'Bourgeoisie Coalition', parts:['fdp','cdu','csu','afd'], spd:false, chancellor:'Friedrich Merz', chancellorParty:'CDU' }
    ];
    var afdPolling = Number(result.shares && result.shares.afd) || 0;
    // Reuse vanilla's urgency threshold (3); in the modern scenario, each 5 AfD polling points add one level.
    var bswEntersParliament = (result.eligible || []).indexOf('bsw') !== -1 && (Number(result.shares && result.shares.bsw) || 0) >= (Number(result.threshold) || 5);
    var leftRightVoteShare = afdPolling + (Number(result.shares && result.shares.bsw) || 0);
    if (bswEntersParliament && leftRightVoteShare > 50) {
      coalitionOptions.push({ id:'left_right', name:'Left-Right Coalition', parts:['afd','bsw'], spd:false,
        chancellor:'Sahra Wagenknecht', chancellorParty:'BSW' });
    }
    function appendButton(parent, label, callback, className) {
      var button = document.createElement('button');
      button.type = 'button';
      button.className = className || 'modern-election-action';
      button.textContent = label;
      button.addEventListener('click', callback);
      parent.appendChild(button);
      return button;
    }
    function returnToGame() {
      qualities.modern_election_flow = 'coalitions';
      qualities.government_formation_pending = 0;
      qualities.government_formed_summary_time = Number(qualities.time) || 0;
      window.dendryUI.dendryEngine.goToScene('modern_government_return');
    }
    function coalitionRelationsOkay(parts) {
      for (var first = 0; first < parts.length; first++) {
        for (var second = first + 1; second < parts.length; second++) {
          if (window.partySystem.relationValue(qualities, parts[first], parts[second]) < 50) return false;
        }
      }
      return true;
    }
    if (mode === 'toleration' && qualities.modern_selected_coalition === 'minority') {
      var toleranceHeading = document.createElement('h2');
      toleranceHeading.textContent = 'Choose a toleration partner';
      controls.appendChild(toleranceHeading);
      var toleranceIntro = document.createElement('p');
      toleranceIntro.textContent = 'Choose a party that can give the SPD a parliamentary majority while supporting the government from outside the cabinet.';
      controls.appendChild(toleranceIntro);
      var tolerationPartners = [
        { id:'union', parts:['cdu','csu'], label:'CDU/CSU', scene:'modern_form_minority_tolerated_union', baseParts:['spd'] },
        { id:'greens', parts:['greens'], label:'Greens', scene:'modern_form_minority_tolerated_greens' },
        { id:'fdp', parts:['fdp'], label:'FDP', scene:'modern_form_minority_tolerated_fdp' },
        { id:'die_linke', parts:['die_linke'], label:'Die Linke', scene:'modern_form_minority_tolerated_left' }
      ];
      var availableTolerationPartners = tolerationPartners.map(function(partner) {
        var seats = coalitionSeatShare(result, partner.parts).seats;
        var cabinetParts = partner.baseParts || ['spd'];
        var baseSeats = coalitionSeatShare(result, cabinetParts).seats;
        var partyShare = partner.parts.reduce(function(total, id) {
          return total + (Number(result.shares && result.shares[id]) || 0);
        }, 0);
        var relationsOkay = partner.parts.every(function(id) {
          return window.partySystem.relationValue(qualities, 'spd', id) > 50;
        });
        var reasons = [];
        if (seats <= 0) reasons.push('This party has no seats in parliament.');
        if (baseSeats + seats < majority) reasons.push('The SPD and this party do not have a parliamentary majority.');
        if (partyShare >= 15) reasons.push('This party is too large to qualify for a toleration agreement (15% vote-share limit).');
        if (!relationsOkay) reasons.push('Relations are too strained for an agreement.');
        if (seats >= baseSeats) reasons.push('This party has at least as many seats as the SPD and would seek cabinet seats rather than support it from outside.');
        return { id:partner.id, parts:partner.parts, label:partner.label, scene:partner.scene, seats:seats,
          cabinetParts:cabinetParts, baseSeats:baseSeats, reasons:reasons };
      });
      if (!availableTolerationPartners.some(function(partner) { return partner.reasons.length === 0; })) {
        var noMajority = document.createElement('p');
        noMajority.className = 'modern-coalition-unavailable-note';
        noMajority.textContent = 'No toleration partner is currently available. See each party for the reasons.';
        controls.appendChild(noMajority);
      }
      availableTolerationPartners.forEach(function(partner) {
        var available = partner.reasons.length === 0;
        var combinedSeats = partner.baseSeats + partner.seats;
        var card = document.createElement('button');
        card.type = 'button';
        card.className = 'modern-coalition-option ' + (available ? 'possible' : 'unavailable');
        card.disabled = !available;
        var choice = document.createElement('span');
        choice.className = 'modern-coalition-choice';
        choice.textContent = 'Ask ' + partner.label + ' for toleration';
        card.appendChild(choice);
        var seatSummary = document.createElement('span');
        seatSummary.className = 'modern-coalition-seat-share';
        seatSummary.textContent = combinedSeats + ' of ' + result.seatTotal + ' seats together';
        card.appendChild(seatSummary);
        if (!available) {
          var reason = document.createElement('p');
          reason.className = 'modern-coalition-unavailable-note';
          reason.textContent = partner.reasons.join(' ');
          card.appendChild(reason);
        }
        card.addEventListener('click', function() {
          if (!available) return;
          qualities.modern_election_flow = 'coalitions';
          qualities.government_parties = partner.cabinetParts.slice();
          qualities.government_toleration_parties = partner.parts.slice();
          qualities.government_type = 'SPD minority government with ' + partner.label + ' toleration';
          qualities.in_grand_coalition = 0;
          qualities.in_weimar_coalition = 0;
          qualities.in_popular_front = 0;
          qualities.in_left_front = 0;
          qualities.in_minority_government = 1;
          qualities.spd_in_government = 1;
          qualities.spd_toleration = 0;
          qualities.spd_caretaker = 0;
          qualities.caretaker_party = null;
          qualities.caretaker_parties = [];
          qualities.government_formation_pending = 0;
          updateModernCabinet(qualities, { parts:partner.cabinetParts, chancellorParty:'SPD' }, result, []);
          window.dendryUI.dendryEngine.goToScene(partner.scene);
        });
        controls.appendChild(card);
      });
      appendButton(controls, 'Back to coalition options', function() {
        qualities.modern_election_flow = 'coalitions';
        qualities.modern_selected_coalition = null;
        renderModernElectionControls(gameState, content);
      }, 'modern-election-action');
      electionLayout.appendChild(controls);
      return;
    }
    if (mode === 'ministries' && qualities.modern_selected_coalition) {
      var coalition = qualities.modern_selected_coalition === 'custom' ? { id:'custom', name: qualities.government_type || 'Coalition Government', parts:(qualities.government_parties || []).slice(), spd:(qualities.government_parties || []).indexOf('spd') !== -1, chancellor:qualities.chancellor, chancellorParty:qualities.chancellor_party } : coalitionOptions.filter(function(option) { return option.id === qualities.modern_selected_coalition; })[0];
      if (!coalition || !coalition.spd) { qualities.modern_election_flow = 'coalitions'; mode = 'coalitions'; }
      else {
        var inCoalition = coalitionSeatShare(result, coalition.parts);
        var spdSeats = Number(result.seats.spd) || 0;
        var ministryCount = inCoalition.seats ? Math.round(10 * spdSeats / inCoalition.seats) : 0;
        var ministryPartners = coalition.parts.filter(function(id) { return id !== 'spd'; });
        if (qualities.union_alliance_active !== 0 && !qualities.union_unified && ministryPartners.indexOf('cdu') !== -1 && ministryPartners.indexOf('csu') !== -1) {
          ministryPartners = ministryPartners.filter(function(id) { return id !== 'csu'; });
        }
        var maxSpdMinistries = Math.max(0, 10 - ministryPartners.length);
        var chosen = Array.isArray(qualities.spd_ministries_selected) ? qualities.spd_ministries_selected : [];
        if (chosen.length > maxSpdMinistries) {
          chosen = chosen.slice(0, maxSpdMinistries);
          qualities.spd_ministries_selected = chosen;
        }
        var chosenPoints = chosen.reduce(function(total, key) {
          var item = modernMinistries.filter(function(entry) { return entry[0] === key; })[0];
          return total + (item ? ministryCost(item, coalition) : 0);
        }, 0);
        var heading = document.createElement('h2'); heading.textContent = 'Choose SPD Ministries'; controls.appendChild(heading);
        var explanation = document.createElement('p');
        explanation.textContent = 'The SPD holds ' + (inCoalition.seats ? (100 * spdSeats / inCoalition.seats).toFixed(1) : '0.0') +
          '% of coalition seats and has ' + ministryCount + ' ministry points. Select which ministries the SPD will control.' +
          (maxSpdMinistries < ministryCount ? ' The SPD can choose up to ' + maxSpdMinistries + ' ministries so every coalition partner receives at least one.' : '');
        controls.appendChild(explanation);
        var progress = document.createElement('p'); progress.className='modern-ministry-progress';
        progress.textContent = chosenPoints + ' of ' + ministryCount + ' ministry points used'; controls.appendChild(progress);
        var list = document.createElement('div'); list.className='modern-ministry-options'; controls.appendChild(list);
        modernMinistries.forEach(function(item) {
          var selected = chosen.indexOf(item[0]) !== -1;
          var cost = ministryCost(item, coalition);
          var domainParty = item[0] === 'environment' && coalition.parts.indexOf('greens') !== -1 ? 'Greens' :
            item[0] === 'finance' && coalition.parts.indexOf('fdp') !== -1 ? 'FDP' : null;
          var button = appendButton(list, item[1], function() {
            if (chosenPoints + cost > ministryCount || chosen.length >= maxSpdMinistries || selected) return;
            chosen.push(item[0]); qualities.spd_ministries_selected = chosen;
            renderModernElectionControls(gameState, content);
          }, 'modern-ministry-choice');
          if (cost > 1) {
            button.appendChild(document.createTextNode(' '));
            var costNote = document.createElement('span'); costNote.className = 'modern-ministry-cost-note';
            costNote.textContent = '(2 Points)'; button.appendChild(costNote);
          }
          if (selected) button.appendChild(document.createTextNode(' — Selected'));
          if (domainParty) {
            button.appendChild(document.createElement('br'));
            var domainNote = document.createElement('span'); domainNote.className = 'modern-ministry-domain-note';
            domainNote.appendChild(document.createTextNode('This is usually the domain of '));
            var partyName = document.createElement('span');
            partyName.innerHTML = window.partySystem.renderName(domainParty === 'Greens' ? 'greens' : 'fdp', domainParty);
            domainNote.appendChild(partyName);
            domainNote.appendChild(document.createTextNode('.'));
            button.appendChild(domainNote);
            var noteFontSize = parseFloat(window.getComputedStyle(domainNote).fontSize) || 12;
            while (domainNote.scrollWidth > domainNote.clientWidth && noteFontSize > 4) {
              noteFontSize -= 0.5;
              domainNote.style.fontSize = noteFontSize + 'px';
            }
          }
          button.disabled = selected || chosen.length >= maxSpdMinistries || chosenPoints + cost > ministryCount;
          if (selected) button.classList.add('selected');
        });
        if (chosenPoints === ministryCount || chosen.length === maxSpdMinistries) {
          appendButton(controls, 'Confirm Cabinet', function() {
            updateModernCabinet(qualities, coalition, result, chosen);
            qualities.government_formation_pending=0; qualities.government_active=1;
            returnToGame();
          }, 'modern-election-action primary');
        }
        var ministryActions = document.createElement('div');
        ministryActions.className = 'modern-ministry-actions';
        var resetPoints = appendButton(ministryActions, 'Reset Points', function() {
          qualities.spd_ministries_selected = [];
          renderModernElectionControls(gameState, content);
        }, 'modern-election-action modern-ministry-control');
        resetPoints.disabled = chosen.length === 0;
        appendButton(ministryActions, 'Back to Coalition Options', function() {
          qualities.modern_election_flow='coalitions'; qualities.modern_selected_coalition=null;
          qualities.spd_ministries_selected=[]; renderModernElectionControls(gameState,content);
        }, 'modern-election-action modern-ministry-control');
        controls.appendChild(ministryActions);
        electionLayout.appendChild(controls); return;
      }
    }

    var heading=document.createElement('h2');
    heading.textContent=isNoSpd ? 'Choose a government without the SPD' : 'Build a governing majority';
    heading.className = 'modern-election-title';
    controls.appendChild(heading);
    if (isNoSpd) {
      var intro = document.createElement('p');
      intro.className = 'modern-election-intro';
      intro.textContent = 'Compare the available parliamentary coalitions and choose one that can govern. An AfD coalition requires a majority, willing partners (relations above 60), and national firewall integrity at 35 or lower.';
      controls.appendChild(intro);
    }
    if (isNoSpd) {
      if (window.modernParliament) {
        var fixedParliament = document.getElementById('main-election-parliament');
        if (fixedParliament) fixedParliament.innerHTML = window.modernParliament.renderResult(result, window.partySystem.parties,
          'Elected Bundestag', null, qualities);
      }
      coalitionOptions.filter(function(option) { return !option.spd; }).forEach(function(option) {
        var parts = option.parts.slice();
        if (qualities.union_unified && (parts.indexOf('cdu') !== -1 || parts.indexOf('csu') !== -1)) {
          parts = parts.filter(function(id) { return id !== 'cdu' && id !== 'csu'; });
          parts.push('ucd');
        }
        var shares = coalitionSeatShare(result, parts);
        var compatible = window.partySystem.canFormCoalition(qualities, parts, 'national') && coalitionRelationsOkay(parts);
        var hasMajority = shares.seats >= majority;
        var available = compatible && hasMajority;
        var card = document.createElement('button');
        card.type = 'button';
        card.className = 'modern-coalition-option ' + (available ? 'possible' : 'unavailable');
        card.disabled = !available;
        var choice = document.createElement('span');
        choice.className = 'modern-coalition-choice';
        choice.innerHTML = 'Let a <strong>' + window.partySystem.colorizeText(option.name) + '</strong> form';
        card.appendChild(choice);
        var seatSummary = document.createElement('span');
        seatSummary.className = 'modern-coalition-seat-share';
        seatSummary.textContent = shares.seats + ' of ' + result.seatTotal + ' seats';
        card.appendChild(seatSummary);
        if (!available) {
          var unavailableReasons = [];
          if (!compatible) unavailableReasons.push('The parties are unwilling or politically incompatible.');
          if (!hasMajority) unavailableReasons.push('This coalition does not have a parliamentary majority.');
          var note = document.createElement('p');
          note.className = 'modern-coalition-unavailable-note';
          note.textContent = unavailableReasons.join(' ');
          card.appendChild(note);
        }
        card.addEventListener('click', function() {
          if (!available) return;
          var coalition = Object.assign({}, option, { parts:parts });
          if (qualities.union_unified && parts.indexOf('ucd') !== -1) coalition.chancellorParty = 'UCD';
          qualities.modern_selected_coalition = option.id;
          qualities.government_parties = parts.slice();
          qualities.government_toleration_parties = [];
          qualities.government_type = option.name;
          var coalitionLeader = largestCoalitionParty(parts, result);
          qualities.chancellor = modernLeaderName(coalitionLeader, qualities);
          qualities.chancellor_party = coalitionLeader.toUpperCase();
          qualities.in_grand_coalition = 0; qualities.in_spd_majority = 0;
          qualities.in_weimar_coalition = 0; qualities.in_popular_front = 0; qualities.in_left_front = 0;
          qualities.in_minority_government = 0; qualities.spd_in_government = 0;
          qualities.spd_toleration = 0; qualities.spd_caretaker = 0;
          qualities.caretaker_party = null; qualities.caretaker_parties = [];
          qualities.government_formation_pending = 0; qualities.government_active = 1;
          updateModernCabinet(qualities, coalition, result, []);
          returnToGame();
        });
        controls.appendChild(card);
      });
      appendButton(controls, 'Show coalitions including the SPD', function() {
        qualities.show_non_spd_coalitions = false;
        qualities.modern_coalition_parts = ['spd'];
        renderModernElectionControls(gameState, content);
      }, 'modern-election-action coalition-toggle');
      electionLayout.appendChild(controls);
      return;
    }
    var eligibleParties = (result.eligible || Object.keys(result.seats || {})).filter(function(id) {
      return id !== 'other' && !(isNoSpd && id === 'spd') && (Number(result.seats[id]) || 0) > 0;
    });
    var unionUnified = !!qualities.union_unified || eligibleParties.indexOf('ucd') !== -1;
    var unionAllied = !unionUnified && qualities.union_alliance_active !== 0 &&
      (eligibleParties.indexOf('cdu') !== -1 || eligibleParties.indexOf('csu') !== -1);
    if (unionUnified) {
      eligibleParties = eligibleParties.filter(function(id) { return id !== 'cdu' && id !== 'csu' && id !== 'ucd'; });
      var unionSeats = Number(result.seats.ucd) || (Number(result.seats.cdu) || 0) + (Number(result.seats.csu) || 0);
      if (unionSeats > 0) eligibleParties.push('ucd');
    } else if (unionAllied) {
      eligibleParties = eligibleParties.filter(function(id) { return id !== 'csu'; });
      if (eligibleParties.indexOf('cdu') === -1) eligibleParties.push('cdu');
    }
    var selectedParts = Array.isArray(qualities.modern_coalition_parts) ? qualities.modern_coalition_parts.slice() : (isNoSpd ? [] : ['spd']);
    if (unionUnified && (selectedParts.indexOf('cdu') !== -1 || selectedParts.indexOf('csu') !== -1)) {
      selectedParts = selectedParts.filter(function(id) { return id !== 'cdu' && id !== 'csu'; }); selectedParts.push('ucd');
    } else if (!unionUnified && eligibleParties.indexOf('ucd') !== -1) {
      selectedParts = selectedParts.filter(function(id) { return id !== 'ucd'; });
      if (eligibleParties.indexOf('cdu') !== -1) selectedParts.push('cdu');
      if (eligibleParties.indexOf('csu') !== -1) selectedParts.push('csu');
    } else if (!unionUnified && selectedParts.indexOf('ucd') !== -1) {
      selectedParts = selectedParts.filter(function(id) { return id !== 'ucd'; });
      if (unionAllied) selectedParts.push('cdu','csu');
      else {
        if ((result.eligible || []).indexOf('cdu') !== -1) selectedParts.push('cdu');
        if ((result.eligible || []).indexOf('csu') !== -1) selectedParts.push('csu');
      }
    } else if (unionAllied && (selectedParts.indexOf('cdu') !== -1 || selectedParts.indexOf('csu') !== -1)) {
      if (selectedParts.indexOf('cdu') === -1) selectedParts.push('cdu');
      if (selectedParts.indexOf('csu') === -1) selectedParts.push('csu');
    }
    selectedParts = selectedParts.filter(function(id) { return eligibleParties.indexOf(id) !== -1 || unionAllied && (id === 'cdu' || id === 'csu'); });
    if (!isNoSpd && eligibleParties.indexOf('spd') !== -1 && selectedParts.indexOf('spd') === -1) selectedParts.unshift('spd');
    qualities.modern_coalition_parts = selectedParts;
    function matchingCoalitionName(parts) {
      var canonical = parts.map(function(id) { return id === 'cdu' || id === 'csu' || id === 'ucd' ? 'union' : id; })
        .filter(function(id, index, all) { return all.indexOf(id) === index; }).sort().join('+');
      var names = {
        'spd+union':'Grand Coalition', 'greens+spd':'Red-Green Coalition', 'fdp+spd':'Social-Liberal Coalition',
        'die_linke+spd':'Red-Pink Coalition', 'greens+spd+union':'Kenya Coalition',
        'fdp+spd+union':'Deutschland Coalition', 'fdp+greens+spd':'Traffic Light Coalition',
        'die_linke+greens+spd':'Leftist Coalition', 'fdp+greens+spd+union':'Great Centrist Coalition',
        'bsw+spd':'Red-Purple Coalition', 'bvp+spd':'Red-Blue Coalition',
        'afd+bsw':'Left-Right Coalition', 'spd':'SPD Majority Government'
      };
      return names[canonical] || (parts.length ? 'Coalition' : 'Governing Majority');
    }
    function coloredCoalitionName(parts) {
      var label = matchingCoalitionName(parts);
      if (!parts.length || label === 'Governing Majority') return label;
      var named = ['Grand Coalition','Kenya Coalition','Deutschland Coalition','Traffic Light Coalition','Great Centrist Coalition','Leftist Coalition','Left Coalition','Left-Right Coalition','SPD Majority Government'];
      if (named.indexOf(label) !== -1) return window.partySystem.colorizeText(label);
      var colorOrder = ['spd','greens','fdp','ucd','cdu','csu','die_linke','bsw','bvp','afd'];
      var colors = parts.slice().sort(function(a,b) { return colorOrder.indexOf(a)-colorOrder.indexOf(b); });
      var colorLabels = { spd:'Red', greens:'Green', fdp:'Yellow', cdu:'Black', csu:'Black', ucd:'Black', die_linke:'Pink', bsw:'Purple', bvp:'Blue', afd:'Blue' };
      var coalitionColors = colors.map(function(id) {
        var text = colorLabels[id] || ((window.partySystem.parties[id] || {}).name || id);
        var color = (window.partySystem.parties[id] || {}).color || '#493719';
        return '<span style="color:' + color + '">' + text + '</span>';
      }).join('–');
      return coalitionColors + ' ' + (label.indexOf('Government') !== -1 ? 'Government' : 'Coalition');
    }
    if (!isNoSpd) heading.innerHTML = (selectedParts.length === 1 && selectedParts[0] === 'spd' ? 'Build an ' : 'Build a ') + coloredCoalitionName(selectedParts);
    if (parliamentPanel && window.modernParliament) {
      if (!preserveChart) {
        parliamentPanel.innerHTML = window.modernParliament.renderResult(result, window.partySystem.parties,
          'Bundestag seat map', selectedParts, qualities);
      } else {
        var seatSummary = parliamentPanel.querySelector('#parliament-coalition-seat-summary');
        if (seatSummary) {
          var selectedSeatCount = coalitionSeatShare(result, selectedParts).seats;
          var majorityNeeded = Math.floor((Number(result.seatTotal) || 0) / 2) + 1;
          seatSummary.textContent = selectedSeatCount + ' of ' + result.seatTotal + ' seats · ' +
            (selectedSeatCount >= majorityNeeded ? 'majority reached (' + majorityNeeded + ' needed)' :
              (majorityNeeded - selectedSeatCount) + ' more needed for a majority (' + majorityNeeded + ' needed)');
        }
      }
    }
    var coalition = null;
    function buildCoalition() {
      var shares = coalitionSeatShare(result, selectedParts);
      var includesSpd = selectedParts.indexOf('spd') !== -1;
      var sorted = selectedParts.slice().sort(function(a,b) { return (Number(result.seats[b])||0)-(Number(result.seats[a])||0); });
      var leader = includesSpd ? 'spd' : sorted[0];
      return { id:'custom', name: selectedParts.length === 1 && leader === 'spd' ? 'SPD Majority Government' : 'Coalition Government',
        parts:selectedParts.slice(), spd:includesSpd, spdMajority:selectedParts.length === 1 && leader === 'spd',
        chancellor:modernLeaderName(leader, qualities),
        chancellorParty:modernPartyLabels[leader] || 'SPD', shares:shares };
    }
    function relationToSpd(id) {
      if (unionAllied && (id === 'cdu' || id === 'csu')) {
        return (window.partySystem.relationValue(qualities, 'spd', 'cdu') +
          window.partySystem.relationValue(qualities, 'spd', 'csu')) / 2;
      }
      return window.partySystem.relationValue(qualities, 'spd', id);
    }
    function evaluateCoalition() {
      coalition = buildCoalition();
      var includesSpd = selectedParts.indexOf('spd') !== -1;
      var partyRelationsOkay = includesSpd
        ? selectedParts.every(function(id) { return id === 'spd' || relationToSpd(id) > 50; })
        : coalitionRelationsOkay(selectedParts);
      var includesUnion = selectedParts.some(function(id) { return id === 'cdu' || id === 'csu' || id === 'ucd'; });
      var partyMixOkay = !(selectedParts.indexOf('die_linke') !== -1 &&
        (selectedParts.indexOf('fdp') !== -1 || includesUnion));
      var factionOkay = true;
      if (selectedParts.includes('fdp') && selectedParts.includes('spd') && spdFactionStrength(qualities,'seeheimer_kreis') < 35) factionOkay = false;
      var compatible = selectedParts.length > 0 && window.partySystem.canFormCoalition(qualities, selectedParts, 'national');
      var majorityOkay = coalition.shares.seats >= majority;
      return {coalition:coalition, relations:partyRelationsOkay, partyMix:partyMixOkay, factions:factionOkay, compatible:compatible, majority:majorityOkay,
        canForm:partyRelationsOkay && partyMixOkay && factionOkay && compatible && majorityOkay};
    }
    function partyGroup(id) {
      if (id === 'cdu' && unionAllied) return ['cdu','csu'];
      return [id];
    }
    function togglePartyFromButton(id) {
      var group = partyGroup(id);
      if (group.indexOf('spd') !== -1) return;
      var alreadySelected = group.every(function(member) { return selectedParts.indexOf(member) !== -1; });
      if (alreadySelected) selectedParts = selectedParts.filter(function(member) { return group.indexOf(member) === -1; });
      else {
        if (group.indexOf('fdp') !== -1 && selectedParts.indexOf('die_linke') !== -1) return;
        if (group.indexOf('die_linke') !== -1 && selectedParts.indexOf('fdp') !== -1) return;
        if (group.some(function(member) { return member === 'cdu' || member === 'csu' || member === 'ucd'; }) &&
            selectedParts.indexOf('die_linke') !== -1) return;
        if (group.indexOf('die_linke') !== -1 &&
            selectedParts.some(function(member) { return member === 'cdu' || member === 'csu' || member === 'ucd'; })) return;
        if (group.indexOf('fdp') !== -1 && selectedParts.indexOf('spd') !== -1 && spdFactionStrength(qualities,'seeheimer_kreis') < 35) return;
        var compatibleRelations = selectedParts.indexOf('spd') !== -1
          ? group.every(function(member) { return relationToSpd(member) > 50; })
          : coalitionRelationsOkay(selectedParts.concat(group));
        if (!compatibleRelations) return;
        group.forEach(function(member) { if (selectedParts.indexOf(member) === -1) selectedParts.push(member); });
      }
      qualities.modern_coalition_parts = selectedParts.slice();
      renderModernElectionControls(gameState, content, true);
    }
    var partyChoices = document.createElement('div');
    partyChoices.className = 'modern-ministry-options modern-coalition-party-options';
    var partyOrder = { die_linke:0, bsw:1, greens:2, fdp:3, cdu:4, csu:4, ucd:4, bvp:4, afd:5 };
    eligibleParties.filter(function(id) { return id !== 'spd' && id !== 'afd'; }).slice().sort(function(a, b) {
      return (partyOrder[a] === undefined ? 99 : partyOrder[a]) - (partyOrder[b] === undefined ? 99 : partyOrder[b]);
    }).forEach(function(id) {
      var group = partyGroup(id);
      var selected = group.every(function(member) { return selectedParts.indexOf(member) !== -1; });
      var unavailableReasons = [];
      if (id === 'afd') unavailableReasons.push('Yea, no way.');
      else {
        if (!selected && id === 'die_linke' && selectedParts.indexOf('fdp') !== -1) unavailableReasons.push('The FDP will not govern in a coalition with Die Linke.');
        if (!selected && id === 'fdp' && selectedParts.indexOf('die_linke') !== -1) unavailableReasons.push('Die Linke will not govern in a coalition with the FDP.');
        if (!selected && id === 'die_linke' && selectedParts.some(function(member) { return member === 'cdu' || member === 'csu' || member === 'ucd'; })) unavailableReasons.push('The CDU/CSU will not govern in a coalition with Die Linke.');
        if (!selected && (id === 'cdu' || id === 'csu' || id === 'ucd') && selectedParts.indexOf('die_linke') !== -1) unavailableReasons.push('The CDU/CSU will not govern in a coalition with Die Linke.');
        if (!selected && id === 'fdp' && selectedParts.indexOf('spd') !== -1 && spdFactionStrength(qualities, 'seeheimer_kreis') < 35) unavailableReasons.push('The Seeheimer Circle is not strong enough to support an SPD–FDP coalition.');
        if (!selected && id !== 'spd' && group.some(function(member) { return relationToSpd(member) <= 50; })) unavailableReasons.push('Relations are too strained');
      }
      var unavailableReason = unavailableReasons.join(' ');
      var label = id === 'cdu' && unionAllied ? 'CDU/CSU' : id === 'ucd' ? 'UCD' :
        (window.partySystem.parties[id] && window.partySystem.parties[id].name) || modernPartyLabels[id] || id;
      var seats = group.reduce(function(total, member) { return total + (Number(result.seats[member]) || 0); }, 0);
      var partyRelation = relationToSpd(id);
      var tooStrainedToSmooth = !selected && partyRelation < 20;
      var needsSmoothing = !selected && partyRelation > 20 && partyRelation < 50;
      var button = document.createElement('button');
      button.type = 'button';
      button.className = 'modern-ministry-choice modern-coalition-party-choice' + (selected ? ' selected' : '');
      button.setAttribute('aria-pressed', selected ? 'true' : 'false');
      button.disabled = id === 'spd' || (!selected && !!unavailableReason);
      button.innerHTML = '<span>' + window.partySystem.renderName(id, label) + '</span><span class="modern-party-choice-seats">' + seats + ' seats</span>';
      if (unavailableReason) {
        var reason = document.createElement('span');
        reason.className = 'modern-party-choice-reason';
        reason.textContent = unavailableReason;
        button.appendChild(reason);
        button.title = unavailableReason;
      }
      button.addEventListener('click', function() { togglePartyFromButton(id); });
      var partyEntry = document.createElement('div');
      partyEntry.className = 'modern-coalition-party-entry';
      partyEntry.appendChild(button);
      if (needsSmoothing) {
        var smoothingFooter = document.createElement('div');
        smoothingFooter.className = 'modern-coalition-smoothing-footer';
        var smoothRelations = document.createElement('button');
        smoothRelations.type = 'button';
        smoothRelations.className = 'modern-election-action modern-coalition-smooth-relations';
        smoothRelations.title = 'Sets relations with ' + label + ' to 55';
        smoothRelations.innerHTML = '<span>Smooth relations</span><span class="modern-coalition-smooth-cost">2 Resources</span>';
        smoothRelations.disabled = (Number(qualities.resources) || 0) < 2;
        smoothRelations.addEventListener('click', function() {
          if ((Number(qualities.resources) || 0) < 2) return;
          qualities.resources = (Number(qualities.resources) || 0) - 2;
          group.forEach(function(member) {
            window.partySystem.setRelation(qualities, 'spd', member, 55);
          });
          if (group.indexOf('cdu') !== -1) window.partySystem.adjustRightWing(qualities, 'cdu', -5);
          else if (id === 'ucd') window.partySystem.adjustRightWing(qualities, 'ucd', -5);
          renderModernElectionControls(gameState, content, true);
        });
        smoothingFooter.appendChild(smoothRelations);
        partyEntry.appendChild(smoothingFooter);
      } else if (tooStrainedToSmooth) {
        var smoothingFooter = document.createElement('div');
        smoothingFooter.className = 'modern-coalition-smoothing-footer';
        var smoothingNote = document.createElement('span');
        smoothingNote.className = 'modern-coalition-smoothing-note';
        smoothingNote.textContent = 'Relations are too strained to smooth over.';
        smoothingFooter.appendChild(smoothingNote);
        partyEntry.appendChild(smoothingFooter);
      }
      partyChoices.appendChild(partyEntry);
    });
    controls.appendChild(partyChoices);
    var status = evaluateCoalition();
    var feedback = document.createElement('p');
    feedback.className = 'modern-coalition-unavailable-note modern-coalition-status-note ' +
      (status.canForm ? 'is-ready' : 'is-pending');
    var statusReasons = [];
    if (!status.partyMix) {
      if (selectedParts.indexOf('fdp') !== -1) statusReasons.push('The FDP will not govern in a coalition with Die Linke, and Die Linke will not govern with the FDP.');
      if (selectedParts.some(function(id) { return id === 'cdu' || id === 'csu' || id === 'ucd'; })) statusReasons.push('The CDU/CSU will not govern in a coalition with Die Linke.');
    }
    if (!status.relations) statusReasons.push('Relations are too strained.');
    if (!status.factions) statusReasons.push('The Seeheimer Circle is not strong enough to support a coalition with the FDP.');
    if (!status.compatible) statusReasons.push('Party compatibility prevents this coalition.');
    if (!status.majority) statusReasons.push('This coalition does not have a parliamentary majority.');
    feedback.textContent = status.canForm
      ? status.coalition.spdMajority ? 'The SPD has a majority and will hold every ministry.' : 'A parliamentary majority is available.'
      : statusReasons.join(' ');
    if (feedback.textContent) controls.appendChild(feedback);
    if (status.canForm) {
      appendButton(controls, status.coalition.spdMajority ? 'Form SPD majority government' : 'Form government with selected parties', function() {
        var option = buildCoalition();
        qualities.modern_selected_coalition = 'custom';
        qualities.government_parties = option.parts.slice();
        qualities.government_toleration_parties = [];
        qualities.government_type = option.name;
        var coalitionLeader = largestCoalitionParty(option.parts, result);
        qualities.chancellor = modernLeaderName(coalitionLeader, qualities);
        qualities.chancellor_party = coalitionLeader.toUpperCase();
        qualities.in_grand_coalition = option.parts.includes('spd') && (option.parts.includes('cdu') || option.parts.includes('ucd')) ? 1 : 0;
        qualities.in_spd_majority = option.spdMajority ? 1 : 0;
        qualities.in_weimar_coalition = 0;
        qualities.in_popular_front = option.parts.includes('spd') && option.parts.includes('die_linke') ? 1 : 0;
        qualities.in_left_front = option.parts.includes('spd') && option.parts.includes('die_linke') && option.parts.includes('greens') ? 1 : 0;
        if (qualities.in_left_front && !qualities.left_coalition_formed_before) {
          ['cdu','csu','fdp'].forEach(function(id) { window.partySystem.adjustRelation(qualities,'spd',id,-25); });
          qualities.party_rightwing = qualities.party_rightwing || {};
          ['fdp','cdu','csu'].forEach(function(id) { qualities.party_rightwing[id] = Math.min(100,(Number(qualities.party_rightwing[id])||0)+5); });
          qualities.left_coalition_formed_before = 1;
          if (window.partySystem.recalculateFirewall) window.partySystem.recalculateFirewall(qualities);
        }
        qualities.in_minority_government = 0; qualities.spd_in_government = option.spd ? 1 : 0;
        qualities.spd_toleration = 0; qualities.spd_caretaker = 0;
        qualities.caretaker_party = null; qualities.caretaker_parties = [];
        qualities.government_active = 1;
        if (option.spd && option.spdMajority) {
          qualities.spd_ministries_selected = modernMinistries.map(function(item) { return item[0]; });
          updateModernCabinet(qualities, option, result, qualities.spd_ministries_selected);
          qualities.government_formation_pending = 0; returnToGame();
        } else if (option.spd) {
          qualities.spd_ministries_selected = [];
          qualities.government_formation_pending = 1;
          qualities.modern_election_flow = 'ministries';
          renderModernElectionControls(gameState, content);
        } else {
          updateModernCabinet(qualities, option, result, []);
          qualities.government_formation_pending = 0; returnToGame();
        }
      }, 'modern-election-action primary');
    }
    appendButton(controls,isNoSpd?'Show coalitions including the SPD':'The SPD refuses to partake in government',function(){
      qualities.show_non_spd_coalitions=!isNoSpd;
      qualities.modern_coalition_parts = isNoSpd ? [] : ['spd'];
      renderModernElectionControls(gameState,content);
    },'modern-election-action coalition-toggle');
    electionLayout.appendChild(controls);
  }

  window.updateSidebar = function() {
      var pollDisclosureState = window.pollDisclosureState || (window.pollDisclosureState = {});
      $('#qualities details.polls-collapsible').each(function() {
          var summary = this.querySelector('summary');
          if (summary) pollDisclosureState[summary.textContent.trim()] = this.open;
      });
      $('#qualities').empty();
      var scene = dendryUI.game.scenes[window.statusTab];
      var gameState = dendryUI.dendryEngine.state;
      if (gameState.sceneId === 'modern_federal_election' && gameState.qualities &&
          (!gameState.qualities.modern_election_result || !gameState.qualities.modern_election_result.seats) &&
          dendryUI.game.scenes.modern_federal_election && window.electionSystem) {
          // Older saves can restore this scene without its derived election result.
          // Re-run the scene setup so its parliament and coalition controls can render.
          dendryUI.dendryEngine._runActions(dendryUI.game.scenes.modern_federal_election.onArrival);
      }
      var eventPanel = document.getElementById('event_qualities');
      if (eventPanel && gameState.qualities && window.partySystem) {
          eventPanel.innerHTML = window.partySystem.renderEventsPanel(gameState.qualities);
          colorEuropeanUnionMentions(eventPanel);
      } else if (eventPanel) eventPanel.innerHTML = '';
      if (gameState.qualities && gameState.qualities.modern_scenario === 1 && window.electionSystem) {
          window.electionSystem.recordPollingHistory(gameState.qualities);
      }
      if (gameState.qualities && window.partySystem) {
          window.partySystem.recordEconomyHistory(gameState.qualities);
      }
      var content = document.getElementById('content');
      var oldElectionPanel = document.getElementById('main-election-parliament');
      if (oldElectionPanel) oldElectionPanel.remove();
      var showElectionResult = gameState.qualities && gameState.qualities.modern_election_result &&
          ['modern_federal_election', 'modern_government_formation'].indexOf(gameState.sceneId) !== -1 &&
          window.modernParliament && content;
      document.body.classList.toggle('election-results-mode', !!showElectionResult);
      var oldFormationSummary = document.getElementById('modern-government-formed-summary');
      if (oldFormationSummary) oldFormationSummary.remove();
      if (gameState.sceneId === 'main' && gameState.qualities &&
          Number(gameState.qualities.government_formed_summary_time) === Number(gameState.qualities.time) &&
          gameState.qualities.modern_election_result) {
          var summary = document.createElement('p');
          summary.id = 'modern-government-formed-summary';
          summary.className = 'modern-government-formed-summary';
          var q = gameState.qualities;
          var spdVote = Number(q.modern_election_result.shares && q.modern_election_result.shares.spd) || 0;
          var partyNames = {spd:'SPD',cdu:'CDU',csu:'CSU',greens:'Greens',fdp:'FDP',die_linke:'Die Linke',afd:'AfD',other:'Other'};
          var members = Array.isArray(q.government_parties) ? q.government_parties : [];
          var displayedMembers = [];
          members.forEach(function(id) {
              var name = partyNames[String(id).toLowerCase()] || String(id);
              if ((id === 'cdu' || id === 'csu') && displayedMembers.indexOf('CDU/CSU') !== -1) return;
              if (id === 'cdu' || id === 'csu') displayedMembers.push('CDU/CSU');
              else if (displayedMembers.indexOf(name) === -1) displayedMembers.push(name);
          });
          var summaryText = 'The SPD got ' + spdVote.toFixed(1) + '% of the vote. A ' +
              (q.government_type || 'coalition government') + ' was formed with ' + displayedMembers.join(', ') +
              '. ' + (q.chancellor || 'The selected leader') + ' is now Chancellor.';
          summary.innerHTML = window.partySystem ? window.partySystem.colorizeText(summaryText) : summaryText;
          content.insertBefore(summary, content.firstChild);
      }
      if (showElectionResult) {
          var panel = document.createElement('div');
          panel.id = 'main-election-parliament';
          panel.innerHTML = window.modernParliament.renderResult(
              gameState.qualities.modern_election_result, window.partySystem.parties, 'Elected Bundestag',
              gameState.qualities.modern_coalition_parts, gameState.qualities
          );
          var choices = content.querySelector('ul.choices');
          if (choices) content.insertBefore(panel, choices);
          else content.appendChild(panel);
          if (gameState.sceneId === 'modern_federal_election') {
              renderModernElectionControls(gameState, content);
          }
      }
      if (window.statusTab === 'status.economy' && window.partySystem) {
          $('#qualities').html(window.partySystem.renderEconomy(gameState.qualities));
          return;
      }
      // Some builds contain no status scenes. Keep rendering the main
      // scene and its choices when the optional sidebar data is absent.
      if (!scene) {
          return;
      }
      if (window.statusTab === 'status.polls' && window.electionSystem) {
          $('#qualities').html(window.electionSystem.renderPolls(gameState.qualities));
          var selectedAxis = window.pollingDemographicAxis || 'region';
          var axisButtons = $('#qualities [data-polling-axis]');
          var axisPanels = $('#qualities [data-polling-axis-panel]');
          if (!axisButtons.filter('[data-polling-axis="' + selectedAxis + '"]').length) selectedAxis = 'region';
          axisButtons.each(function() {
              var selected = this.getAttribute('data-polling-axis') === selectedAxis;
              this.classList.toggle('active', selected);
              this.setAttribute('aria-selected', String(selected));
              this.tabIndex = selected ? 0 : -1;
          });
          axisPanels.each(function() {
              var selected = this.getAttribute('data-polling-axis-panel') === selectedAxis;
              this.hidden = !selected;
              this.setAttribute('aria-hidden', String(!selected));
          });
          $('#qualities details.polls-collapsible').each(function() {
              var summary = this.querySelector('summary');
              var key = summary && summary.textContent.trim();
              if (key && Object.prototype.hasOwnProperty.call(pollDisclosureState, key)) {
                  this.open = pollDisclosureState[key];
              }
          });
          return;
      }
      if (window.partySystem) {
          var partyPanel = window.partySystem.renderSidebar(
              window.statusTab, dendryUI.dendryEngine.state.qualities
          );
          if (partyPanel !== null) {
              $('#qualities').html(partyPanel);
              var politicsDetails = document.querySelector('#qualities details.politics-details');
              if (politicsDetails) {
                  politicsDetails.addEventListener('toggle', function() {
                      window.partySystem.setDetailsExpanded(this.open);
                  });
              }
              return;
          }
      }
      dendryUI.dendryEngine._runActions(scene.onArrival);
      var displayContent = dendryUI.dendryEngine._makeDisplayContent(scene.content, true);
      $('#qualities').append(dendryUI.contentToHTML.convert(displayContent));
  };

  window.changeTab = function(newTab, tabId) {
      if (tabId == 'poll_tab' && dendryUI.dendryEngine.state.qualities.historical_mode) {
          window.alert('Polls are not available in historical mode.');
          return;
      }
      var tabButton = document.getElementById(tabId);
      var tabButtons = document.getElementsByClassName('tab_button');
      
      // Fixed: Scoped 'i' variable to avoid leaking into global window scope
      for (var i = 0; i < tabButtons.length; i++) {
        tabButtons[i].className = tabButtons[i].className.replace(' active', '');
      }
      tabButton.className += ' active';
      window.statusTab = newTab;
      if (document.body.classList.contains('mobile-game-view') ||
          document.body.classList.contains('mobile-status-view')) {
          var statsSidebar = document.getElementById('stats_sidebar');
          if (statsSidebar && statsSidebar.contains(document.getElementById('content'))) {
              window.showMobilePanelTab('status');
          }
      }
      window.updateSidebar();
  };

  window.showMobileGameTab = function() {
      window.showMobilePanelTab('play');
  };

  window.onDisplayContent = function() {
      window.updateSidebar();
  };

  window.clearNotifications = function() {
      var state = ui && ui.dendryEngine && ui.dendryEngine.state;
      var qualities = state && state.qualities;
      if (!qualities) return;
      qualities.notifications = [];
      qualities.notifications_rendered_id = Math.max(
          Number(qualities.notifications_rendered_id) || 0,
          (Number(qualities.notification_next_id) || 1) - 1
      );
      window.updateSidebar();
  };

  window.displayPinnedCards = function(cards) {
      if (!window.dendryUI) return;
      var ui = window.dendryUI;
      var $content = ui.$content;
      if (cards && cards.length) {
          var qualities = ui.dendryEngine.state.qualities || {};
          var description = qualities.pinnedCardsDescription || window.pinnedCardsDescription || "Pinned cards - click a card to play.";
          $content.append($('<hr>').addClass('advisor-section-divider'));
          $content.append($('<p>').addClass('pinned-text-description').text(description));

          var $cards = $('<ul>').addClass('pinned-cards');
          cards.forEach(function(card) {
              var $item = $('<li>').addClass('pinned-card');
              var $link = $('<a>').addClass('card').attr({href: '#', 'card-id': card.id, title: card.title});
              if (card.image) $link.append($('<img>').addClass('card-img').attr('src', card.image));
              if (card.subtitle) $link.append($('<span>').addClass('card-tooltip').text(card.subtitle));
              $item.append($link);
              $item.append($('<span>').addClass('card-caption').text(card.title));
              $cards.append($item);
          });
          $content.append($cards);
      }

      var sceneId = ui.dendryEngine.state.sceneId;
      if (/(^|[._])main(?:_easy)?$/.test(sceneId)) {
          $('<button>').attr('type', 'button').addClass('change-advisors-button').text('Change advisors')
              .on('click', function() { ui.dendryEngine.goToScene('shuffle_leadership'); })
              .appendTo($content);
      }
  };

  /*
   * quality - a number between max and min
   * qualityName - the name of the quality
   * max and min - numbers
   * colors - if true/1, will use color scheme (green to yellow to red)
   */
  window.generateBar = function(quality, qualityName, max, min, colors) {
      var bar = document.createElement('div');
      bar.className = 'bar';
      var value = document.createElement('div');
      value.className = 'barValue';
      var width = (quality - min) / (max - min);

      if (width > 1) {
          width = 1;
      } else if (width < 0) {
          width = 0;
      }

      value.style.width = Math.round(width * 100) + '%';
      if (colors) {
          value.style.backgroundColor = window.probToColor(width * 100);
      }
      bar.textContent = qualityName + ': ' + quality;
      if (colors) {
          bar.textContent += '/' + max;
      }
      bar.appendChild(value);
      return bar;
  };

  window.justLoaded = true;
  window.statusTab = "status";

  window.dendryModifyUI = main;
  console.log("Modifying stats: see dendryUI.dendryEngine.state.qualities");

  window.onload = function() {
    applyUtilityLinksLocation(getUtilityLinksLocation());
    if (window.dendryUI && window.dendryUI.loadSettings) {
      window.dendryUI.loadSettings({show_portraits: false});
      if (window.dendryUI.dark_mode) {
          document.body.classList.add('dark-mode');
      }
      applyThemeBackground();
    }
    window.pinnedCardsDescription = "Advisor cards - actions are only usable once per 6 months.";
  };

}());
