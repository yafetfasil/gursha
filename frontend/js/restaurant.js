'use strict';

$(function () {
  const $error = $('.form-error').first();
  const id = new URLSearchParams(window.location.search).get('id');
  const newCartDialog = document.getElementById('new-cart-dialog');
  const $basketBar = $('#basket-bar');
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

  function facts(restaurant) {
    const list = [];
    const orderable = Gursha.isOrderable(restaurant);
    list.push($('<li class="fact-pill fact-status"></li>')
      .toggleClass('is-open', orderable)
      .text(orderable ? 'Open now' : Gursha.statusText(restaurant)));
    if (restaurant.distance_m !== undefined && restaurant.in_range !== false) {
      list.push($('<li class="fact-pill"></li>').text(restaurant.eta_minutes + ' min'));
      list.push($('<li class="fact-pill"></li>').text(Gursha.euros(restaurant.fee_cents) + ' delivery'));
      list.push($('<li class="fact-pill"></li>').text(Gursha.km(restaurant.distance_m)));
    }
    if (restaurant.min_order_cents) {
      list.push($('<li class="fact-pill"></li>').text('Minimum ' + Gursha.euros(restaurant.min_order_cents)));
    }
    return list;
  }

  function render(restaurant, categories, location) {
    document.title = restaurant.name + ' · Gursha';
    Gursha.showLocation(location);
    $('.restaurant-cuisine').text(restaurant.cuisine);
    $('.restaurant-title').text(restaurant.name);
    $('.restaurant-sub').text(restaurant.description || '').prop('hidden', !restaurant.description);
    $('.restaurant-facts').empty().append(facts(restaurant));
    $('.restaurant-address').text(restaurant.address);
    // The wide photo fits the header best; restaurants without one show their card photo.
    const headerPhoto = restaurant.hero_image || restaurant.image;
    if (headerPhoto) {
      $('.cover-img').attr('src', headerPhoto).prop('hidden', false);
      $('#restaurant-hero').addClass('has-photo');
    }

    categories.forEach(function (category, index) {
      const sectionId = 'section-' + (index + 1);
      $('<a>', { 'class': 'chip', href: '#' + sectionId }).text(category.name).appendTo('.menu-nav');

      const $section = Gursha.fromTemplate('menu-section-template');
      $section.find('.menu-heading').attr('id', sectionId).text(category.name);

      category.items.forEach(function (item) {
        const $dish = Gursha.fromTemplate('dish-template');
        const price = Gursha.euros(item.price_cents);
        $dish.attr('data-item', item.id).attr('data-name', item.name);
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

    $('#restaurant-hero, #restaurant').prop('hidden', false);
  }

  // Each dish's button shows how many are already in the basket.
  function markDishes() {
    $('#menu .dish').each(function () {
      const $dish = $(this);
      const name = $dish.attr('data-name');
      const count = Gursha.cart.quantityOf(Number($dish.attr('data-item')));
      const $button = $dish.find('.js-add');
      if ($button.prop('disabled')) {
        return;
      }
      $button.toggleClass('is-in-cart', count > 0)
        .text(count > 0 ? count : '+')
        .attr('aria-label', count > 0 ? 'Add another ' + name + ', ' + count + ' in your basket' : 'Add ' + name);
    });
  }

  // Phones: a bar at the bottom opens the basket when it holds dishes from this restaurant.
  function renderBasketBar(cart) {
    const count = cart.lines.reduce(function (sum, line) { return sum + line.quantity; }, 0);
    const here = cart.restaurant && String(cart.restaurant.id) === id;
    $basketBar.prop('hidden', !(here && count > 0));
    $basketBar.find('.basket-bar-count').text(count);
    $basketBar.find('.basket-bar-total').text(Gursha.euros(cart.total_cents));
  }

  $(document).on('gursha:cart-changed', function (event, cart) {
    markDishes();
    renderBasketBar(cart);
  });

  $basketBar.on('click', function () {
    $('.nav-cart').trigger('click');
  });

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