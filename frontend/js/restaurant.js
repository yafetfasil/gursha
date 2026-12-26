'use strict';

$(function () {
  const $error = $('.form-error').first();
  const id = new URLSearchParams(window.location.search).get('id');
  const newCartDialog = document.getElementById('new-cart-dialog');
  let pendingItem = null;

  // Fees, times and the cart depend on the address: reload after it changes.
  $(document).on('gursha:location-changed', function () {
    window.location.reload();
  });

  if (!/^[0-9]+$/.test(id || '')) {
    $error.text('Restaurant not found.').prop('hidden', false);
    return;
  }

  $('#restaurant-cart').append(Gursha.cart.panel('cart-title'));

  $.getJSON('/api/restaurants/' + id)
    .done(function (data) {
      render(data.restaurant, data.categories, data.location);
      Gursha.cart.load();
    })
    .fail(function (xhr) {
      $error.text(Gursha.errorMessage(xhr)).prop('hidden', false);
    });

  function render(restaurant, categories, location) {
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
        $dish.attr('data-item', item.id);
        $dish.find('.dish-name').text(item.name);
        $dish.find('.dish-desc').text(item.description || '');
        $dish.find('.dish-price').text(item.is_available ? price : price + ' · Sold out');
        $dish.find('.icon-btn')
          .addClass('js-add')
          .attr('aria-label', 'Add ' + item.name)
          .prop('disabled', !item.is_available);
        if (!item.is_available) {
          $dish.addClass('is-sold-out');
        }
        $section.find('.dish-list').append($dish);
      });

      $('#menu').append($section);
    });

    $('#restaurant').prop('hidden', false);
  }

  $('#menu').on('click', '.js-add', function () {
    const itemId = Number($(this).closest('.dish').attr('data-item'));
    Gursha.cart.setQuantity(itemId, Gursha.cart.quantityOf(itemId) + 1);
  });

  $(document).on('gursha:cart-conflict', function (event, itemId, body) {
    pendingItem = itemId;
    $('#new-cart-text').text(body.error + ' Start a new cart with ' + body.restaurant + ' instead?');
    newCartDialog.showModal();
  });

  $('#new-cart-dialog .js-cancel').on('click', function () {
    newCartDialog.close();
  });

  $('#new-cart-form').on('submit', function (event) {
    event.preventDefault();
    newCartDialog.close();
    Gursha.cart.clear().done(function () {
      Gursha.cart.setQuantity(pendingItem, 1);
    });
  });
});