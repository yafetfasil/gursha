'use strict';

// Home page: photo hero, restaurant list with food search and cuisine chips, and the
// customer's order on its way. Searching happens in the browser on data already loaded,
// so it is instant and the search words never leave the page.
$(function () {
  const $grid = $('#restaurant-grid');
  const $laterGrid = $('#later-grid');
  const $laterTitle = $('#later-title');
  const $count = $('#restaurant-count');
  const $chips = $('#cuisine-chips');
  const $search = $('#food-search');
  const $heroButton = $('#hero-address-btn');

  const SLIDE_MS = 5000;
  const MAX_SLIDES = 4;
  const ACTIVE_STEPS = ['placed', 'preparing', 'ready', 'picked_up'];
  const LIVE_LABELS = {
    placed: 'Waiting for the restaurant',
    preparing: 'Being prepared',
    ready: 'Ready for pickup',
    picked_up: 'On the way'
  };

  let restaurants = [];
  let location = null;
  let cuisine = '';      // '' = All
  let query = '';
  let liveOrder = null;

  // Lower case, accents removed: "Caffè" and "caffe" match the same way.
  function fold(text) {
    return String(text).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  }

  function words(text) {
    return fold(text).split(/\s+/).filter(Boolean);
  }

  // A restaurant matches when every search word appears in its name, cuisine or a dish.
  function matches(restaurant, terms) {
    const haystack = fold([restaurant.name, restaurant.cuisine].concat(restaurant.dishes || []).join(' '));
    return terms.every(function (term) {
      return haystack.indexOf(term) !== -1;
    });
  }

  // When the match came from the menu, name the dish on the card ("Serves Margherita").
  function matchingDish(restaurant, terms) {
    const own = fold(restaurant.name + ' ' + restaurant.cuisine);
    if (terms.every(function (term) { return own.indexOf(term) !== -1; })) {
      return null;
    }
    return (restaurant.dishes || []).find(function (dish) {
      const folded = fold(dish);
      return terms.some(function (term) { return folded.indexOf(term) !== -1; });
    }) || null;
  }

  function cuisineLine(restaurant) {
    return restaurant.distance_m === undefined
      ? restaurant.cuisine
      : restaurant.cuisine + ' · ' + Gursha.km(restaurant.distance_m);
  }

  function renderChips() {
    const cuisines = [...new Set(restaurants.map(function (r) { return r.cuisine; }))].sort();
    if (cuisine !== '' && cuisines.indexOf(cuisine) === -1) {
      cuisine = '';   // the chosen cuisine is no longer in the list (new address)
    }
    $chips.empty();
    [''].concat(cuisines).forEach(function (name) {
      const active = name === cuisine;
      $('<button class="chip" type="button"></button>')
        .text(name === '' ? 'All' : name)
        .attr('data-cuisine', name)
        .attr('aria-pressed', String(active))
        .toggleClass('is-active', active)
        .appendTo($chips);
    });
  }

  function countText(shown, total) {
    if (location && total === 0) {
      return 'No restaurants deliver to this address yet. Try another address nearby.';
    }
    if (query !== '' || cuisine !== '') {
      if (shown === 0) {
        return 'Nothing matches' + (query ? ' “' + query + '”' : '') + '. Try another dish or cuisine.';
      }
      return shown + (shown === 1 ? ' result' : ' results') + (query ? ' for “' + query + '”' : '') + '.';
    }
    if (location) {
      return total + (total === 1 ? ' restaurant delivers' : ' restaurants deliver') + ' to ' + location.split(',')[0] + '.';
    }
    return 'Set your address to see delivery fees and times.';
  }

  function card(restaurant, terms) {
    const orderable = Gursha.isOrderable(restaurant);
    const $card = Gursha.fromTemplate('restaurant-card-template');
    $card.attr('href', 'restaurant.html?id=' + restaurant.id);
    $card.find('.card-title').text(restaurant.name);
    $card.find('.card-cuisine').text(cuisineLine(restaurant));
    $card.find('.card-status').text(orderable ? 'Open now' : Gursha.statusText(restaurant));
    const dish = terms.length ? matchingDish(restaurant, terms) : null;
    if (dish) {
      $card.find('.card-match').text('Serves ' + dish).prop('hidden', false);
    }
    if (restaurant.image) {
      $card.find('.card-img').attr('src', restaurant.image).prop('hidden', false);
    }
    if (orderable && restaurant.distance_m !== undefined) {
      $card.find('.card-eta').text(restaurant.eta_minutes + ' min');
      $card.find('.card-fee').text(Gursha.euros(restaurant.fee_cents));
      $card.find('.card-badges').prop('hidden', false);
    }
    if (!orderable) {
      $card.addClass('is-closed');
    }
    return $card;
  }

  // Restaurants you can order from now come first; the rest sit under their own heading.
  // Each group keeps the server's order (nearest first once an address is set).
  function render() {
    const terms = words(query);
    const list = restaurants.filter(function (r) {
      return (cuisine === '' || r.cuisine === cuisine) && matches(r, terms);
    });
    const open = list.filter(Gursha.isOrderable);
    const later = list.filter(function (r) { return !Gursha.isOrderable(r); });
    const onlyClosed = later.every(function (r) { return !r.is_open && !r.is_paused && r.in_range !== false; });

    $count.text(countText(list.length, restaurants.length));
    $grid.empty().append(open.map(function (r) { return card(r, terms); }));
    $laterGrid.empty().append(later.map(function (r) { return card(r, terms); }));
    $laterTitle.text(onlyClosed ? 'Opening later' : 'Not available right now').prop('hidden', later.length === 0);
  }

  // Hero: the photos of nearby restaurants take turns, open ones first.
  const hero = (function () {
    const $track = $('#hero-track');
    const $dots = $('#hero-dots');
    const $caption = $('#hero-caption');
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let slides = [];
    let index = 0;
    let timer = null;
    let paused = false;

    function show(i) {
      index = i;
      $track.attr('data-slide', i);
      $dots.children().each(function (n) {
        $(this).attr('aria-pressed', String(n === i));
      });
      const r = slides[i];
      $caption.attr('href', 'restaurant.html?id=' + r.id);
      $caption.find('img').attr('src', r.image);
      $caption.find('.hero-caption-name').text(r.name);
      $caption.find('.hero-caption-meta').text(cuisineLine(r));
      $caption.prop('hidden', false);
    }

    function stop() {
      window.clearInterval(timer);
      timer = null;
    }

    function start() {
      stop();
      if (slides.length > 1 && !paused && !reduceMotion.matches && !document.hidden) {
        timer = window.setInterval(function () { show((index + 1) % slides.length); }, SLIDE_MS);
      }
    }

    function load(list) {
      slides = list.filter(function (r) { return r.image; })
        .sort(function (a, b) { return Gursha.isOrderable(b) - Gursha.isOrderable(a); })
        .slice(0, MAX_SLIDES);
      $track.empty();
      $dots.empty();
      if (slides.length === 0) {
        $caption.prop('hidden', true);
        stop();
        return;
      }
      slides.forEach(function (r, n) {
        $('<img class="hero-slide" alt="">').attr('src', r.image).appendTo($track);
        if (slides.length > 1) {
          $('<button class="hero-dot" type="button"></button>')
            .attr('aria-label', 'Show ' + r.name)
            .on('click', function () { show(n); start(); })
            .appendTo($dots);
        }
      });
      show(0);
      start();
    }

    // Hold still while someone reads or uses the hero.
    $('.hero-photo').on('mouseenter focusin', function () { paused = true; stop(); })
      .on('mouseleave focusout', function () { paused = false; start(); });
    $(document).on('visibilitychange', start);
    if (reduceMotion.addEventListener) {
      reduceMotion.addEventListener('change', start);
    }

    return { load: load };
  }());

  function renderLiveOrder() {
    const $live = $('#live-order');
    if (!liveOrder) {
      $live.prop('hidden', true);
      return;
    }
    const step = ACTIVE_STEPS.indexOf(liveOrder.status);
    const restaurant = restaurants.find(function (r) { return r.name === liveOrder.restaurant; });
    $live.attr('href', 'order.html?ref=' + encodeURIComponent(liveOrder.ref));
    $live.find('.live-order-status').text(LIVE_LABELS[liveOrder.status]);
    $live.find('.live-order-title').text(liveOrder.restaurant);
    $live.find('.live-order-steps span').each(function (n) {
      $(this).toggleClass('is-done', n <= step);
    });
    $live.find('.live-order-img').attr('src', restaurant && restaurant.image ? restaurant.image : 'img/sefed.svg');
    $live.prop('hidden', false);
  }

  function loadRestaurants() {
    $count.text('Loading restaurants…');
    $.getJSON('/api/restaurants')
      .done(function (data) {
        restaurants = data.restaurants;
        location = data.location;
        Gursha.showLocation(location);
        $heroButton.prop('hidden', Boolean(location));
        renderChips();
        render();
        hero.load(restaurants);
        renderLiveOrder();
      })
      .fail(function () {
        $count.text('Restaurants could not be loaded. Please try again.');
      });
  }

  // Signed-in customers see their order on its way instead of the partner invitations.
  Gursha.me().done(function (user) {
    if (!user) {
      return;
    }
    $('#join').prop('hidden', true);
    if (user.role !== 'customer') {
      return;
    }
    $.getJSON('/api/orders').done(function (data) {
      liveOrder = data.orders.find(function (order) {
        return ACTIVE_STEPS.indexOf(order.status) !== -1;
      }) || null;
      renderLiveOrder();
    });
  });

  // Filter on every keystroke.
  $search.on('input', function () {
    query = $search.val().trim();
    render();
  });

  // Enter, the phone's Search key or the button jumps down to the results.
  $('#food-search-form').on('submit', function (event) {
    event.preventDefault();
    document.getElementById('near-title').scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  // One listener on the container handles every chip, even ones added later (event delegation).
  $chips.on('click', '.chip', function () {
    cuisine = $(this).attr('data-cuisine');
    renderChips();
    render();
  });

  $(document).on('gursha:location-changed', loadRestaurants);

  loadRestaurants();
});