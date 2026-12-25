'use strict';

$(function () {
  const $error = $('.form-error');
  const id = new URLSearchParams(window.location.search).get('id');

  $('.address-pill').on('click', function () {
    window.location.href = 'index.html';
  });

  if (!/^[0-9]+$/.test(id || '')) {
    $error.text('Restaurant not found.').prop('hidden', false);
    return;
  }

  $.getJSON('/api/restaurants/' + id)
    .done(function (data) {
      render(data.restaurant, data.categories, data.location);
    })
    .fail(function (xhr) {
      $error.text(Gursha.errorMessage(xhr)).prop('hidden', false);
    });

  function render(restaurant, categories, location) {
    const orderable = Gursha.isOrderable(restaurant);

    document.title = restaurant.name + ' · Gursha';
    Gursha.showLocation(location);
    $('.restaurant-title').text(restaurant.name);
    $('.restaurant-sub').text(restaurant.description || restaurant.cuisine);
    $('.restaurant-facts').text(Gursha.statusText(restaurant) + ' · ' + restaurant.address);
    if (restaurant.image) {
      $('.cover-img').attr('src', restaurant.image).prop('hidden', false);
    }

    categories.forEach(function (category, index) {
      const sectionId = 'section-' + (index + 1);
      $('<a>', { 'class': 'chip', href: '#' + sectionId }).text(category.name).appendTo('.menu-nav');

      const $section = Gursha.fromTemplate('menu-section-template');
      $section.find('.menu-heading').attr('id', sectionId).text(category.name);

      category.items.forEach(function (item) {
        const $dish = Gursha.fromTemplate('dish-template');
        const price = Gursha.euros(item.price_cents);
        $dish.find('.dish-name').text(item.name);
        $dish.find('.dish-desc').text(item.description || '');
        $dish.find('.dish-price').text(item.is_available ? price : price + ' · Sold out');
        $dish.find('.icon-btn')
          .attr('aria-label', 'Add ' + item.name)
          .prop('disabled', !item.is_available || !orderable);
        if (!item.is_available) {
          $dish.addClass('is-sold-out');
        }
        $section.find('.dish-list').append($dish);
      });

      $('#menu').append($section);
    });

    $('#restaurant').prop('hidden', false);
  }
});