'use strict';

$(function () {
  const $error = $('.form-error').first();
  const id = new URLSearchParams(window.location.search).get('id');
  const newCartDialog = document.getElementById('new-cart-dialog');
  let cart = null;
  let pendingItem = null;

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
      loadCart();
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

  // ---- Cart ----
  function quantityOf(itemId) {
    const line = cart && cart.lines.find(function (l) { return l.item_id === itemId; });
    return line ? line.quantity : 0;
  }

  function renderCart(data) {
    cart = data;
    const $lines = $('#cart-lines').empty();
    const hasLines = data.lines.length > 0;

    $('#cart-from').text(hasLines && data.restaurant ? 'From ' + data.restaurant.name : 'Add dishes to start an order.');
    data.lines.forEach(function (line) {
      const $line = Gursha.fromTemplate('cart-line-template');
      $line.attr('data-item', line.item_id).toggleClass('is-unavailable', !line.available);
      $line.find('.cart-line-name').text(line.name);
      $line.find('.qty-value').text(line.quantity);
      $line.find('.js-minus').attr('aria-label', 'Remove one ' + line.name);
      $line.find('.js-plus').attr('aria-label', 'Add one ' + line.name).prop('disabled', !line.available);
      $line.find('.cart-line-price').text(Gursha.euros(line.line_cents));
      $lines.append($line);
    });
    $lines.prop('hidden', !hasLines);

    $('#cart-subtotal').text(Gursha.euros(data.subtotal_cents));
    $('#cart-fee').text(data.fee_cents === null ? '—' : Gursha.euros(data.fee_cents));
    $('#cart-total').text(Gursha.euros(data.total_cents));
    $('#cart-sums').prop('hidden', !hasLines);

    const $problems = $('#cart-problems').empty();
    data.problems.forEach(function (p) {
      $('<li>').text(p.message).appendTo($problems);
    });
    $problems.prop('hidden', data.problems.length === 0 || !hasLines);

    $('#checkout-btn').prop('disabled', !data.can_checkout);
    $(document).trigger('gursha:cart-changed', [data]);
  }

  function loadCart() {
    $.getJSON('/api/cart').done(renderCart);
  }

  function setQuantity(itemId, quantity) {
    $('#cart-error').prop('hidden', true);
    return Gursha.post('/api/cart/items', { item_id: itemId, quantity: quantity })
      .done(renderCart)
      .fail(function (xhr) {
        const body = xhr.responseJSON || {};
        if (xhr.status === 409 && body.code === 'other_restaurant') {
          pendingItem = itemId;
          $('#new-cart-text').text(body.error + ' Start a new cart with ' + body.restaurant + ' instead?');
          newCartDialog.showModal();
          return;
        }
        $('#cart-error').text(Gursha.errorMessage(xhr)).prop('hidden', false);
      });
  }

  $('#menu').on('click', '.js-add', function () {
    const itemId = Number($(this).closest('.dish').attr('data-item'));
    setQuantity(itemId, quantityOf(itemId) + 1);
  });

  $('#cart-lines').on('click', '.js-plus, .js-minus', function () {
    const itemId = Number($(this).closest('.cart-line').attr('data-item'));
    const step = $(this).hasClass('js-plus') ? 1 : -1;
    setQuantity(itemId, quantityOf(itemId) + step);
  });

  $('#new-cart-dialog .js-cancel').on('click', function () {
    newCartDialog.close();
  });

  $('#new-cart-form').on('submit', function (event) {
    event.preventDefault();
    newCartDialog.close();
    Gursha.post('/api/cart/clear', {}).done(function () {
      setQuantity(pendingItem, 1);
    });
  });

  $('#checkout-btn').on('click', function () {
    window.location.href = 'checkout.html';
  });
});