'use strict';

$(function () {
  const $grid = $('#restaurant-grid');
  const $count = $('#restaurant-count');

  $.getJSON('/api/restaurants')
    .done(function (data) {
      const list = data.restaurants.slice().sort(function (a, b) {
        return Gursha.isOrderable(b) - Gursha.isOrderable(a);
      });
      const orderable = list.filter(Gursha.isOrderable).length;
      $count.text(orderable + ' of ' + list.length + ' restaurants are taking orders now.');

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
    })
    .fail(function () {
      $count.text('Restaurants could not be loaded. Please try again.');
    });
});