'use strict';

$(function () {
  const $grid = $('#restaurant-grid');
  const $count = $('#restaurant-count');
  const $heroButton = $('#hero-address-btn');

  function render(list, location) {
    $grid.empty();
    $heroButton.text(location ? 'Change delivery address' : 'Set your delivery address');

    if (location && list.length === 0) {
      $count.text('No restaurants deliver to this address yet. Try another address nearby.');
      return;
    }

    if (location) {
      $count.text(list.length + (list.length === 1 ? ' restaurant delivers' : ' restaurants deliver') + ' to this address, nearest first.');
    } else {
      list = list.slice().sort(function (a, b) {
        return Gursha.isOrderable(b) - Gursha.isOrderable(a);
      });
      $count.text('Enter your address to see delivery fees and times.');
    }

    list.forEach(function (restaurant) {
      const $card = Gursha.fromTemplate('restaurant-card-template');
      $card.attr('href', 'restaurant.html?id=' + restaurant.id);
      $card.find('.card-title').text(restaurant.name);
      $card.find('.card-cuisine').text(restaurant.cuisine);
      $card.find('.card-status').text(Gursha.statusText(restaurant));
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
        Gursha.showLocation(data.location);
        render(data.restaurants, data.location);
      })
      .fail(function () {
        $count.text('Restaurants could not be loaded. Please try again.');
      });
  }

  $(document).on('gursha:location-changed', loadRestaurants);

  loadRestaurants();
});