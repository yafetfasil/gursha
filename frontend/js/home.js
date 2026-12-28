'use strict';

// Home page: restaurant list with food search and cuisine chips.
// Searching happens in the browser on data already loaded, so it is instant and the
// search words never leave the page.
$(function () {
  const $grid = $('#restaurant-grid');
  const $count = $('#restaurant-count');
  const $chips = $('#cuisine-chips');
  const $search = $('#food-search');
  const $heroButton = $('#hero-address-btn');

  let restaurants = [];
  let location = null;
  let cuisine = '';      // '' = All
  let query = '';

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
      return total + (total === 1 ? ' restaurant delivers' : ' restaurants deliver') + ' to this address, nearest first.';
    }
    return 'Set your address to see delivery fees and times.';
  }

  function render() {
    const terms = words(query);
    // Restaurants you can order from now come first; the sort is stable, so each group keeps
    // the server's order (nearest first once an address is set).
    const list = restaurants.filter(function (r) {
      return (cuisine === '' || r.cuisine === cuisine) && matches(r, terms);
    }).sort(function (a, b) {
      return Gursha.isOrderable(b) - Gursha.isOrderable(a);
    });

    $count.text(countText(list.length, restaurants.length));
    $grid.empty();

    list.forEach(function (restaurant) {
      const $card = Gursha.fromTemplate('restaurant-card-template');
      $card.attr('href', 'restaurant.html?id=' + restaurant.id);
      $card.find('.card-title').text(restaurant.name);
      $card.find('.card-cuisine').text(restaurant.cuisine);
      $card.find('.card-status').text(Gursha.statusText(restaurant));
      const dish = terms.length ? matchingDish(restaurant, terms) : null;
      if (dish) {
        $card.find('.card-match').text('Serves ' + dish).prop('hidden', false);
      }
      if (restaurant.image) {
        $card.find('.card-img').attr('src', restaurant.image).prop('hidden', false);
      }
      if (!Gursha.isOrderable(restaurant)) {
        $card.addClass('is-closed');
      }
      $grid.append($card);
    });
  }

  function loadRestaurants() {
    $count.text('Loading restaurants…');
    $.getJSON('/api/restaurants')
      .done(function (data) {
        restaurants = data.restaurants;
        location = data.location;
        Gursha.showLocation(location);
        $heroButton.text(location ? 'Change delivery address' : 'Set your delivery address');
        renderChips();
        render();
      })
      .fail(function () {
        $count.text('Restaurants could not be loaded. Please try again.');
      });
  }

  // Filter on every keystroke.
  $search.on('input', function () {
    query = $search.val().trim();
    render();
  });

  // Enter (or the phone's Search key) jumps down to the results.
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