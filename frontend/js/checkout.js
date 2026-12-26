'use strict';

$(function () {
  const $form = $('#checkout-form');
  const $error = $('#checkout-error');
  const $pay = $('#pay-btn');

  function show(id) {
    $('#checkout-loading').prop('hidden', true);
    $('#' + id).prop('hidden', false);
  }

  function renderSummary(cart) {
    $('#back-to-menu').attr('href', 'restaurant.html?id=' + cart.restaurant.id);
    $('#summary-from').text('From ' + cart.restaurant.name);

    const $lines = $('#summary-lines').empty();
    cart.lines.forEach(function (line) {
      $('<li class="summary-line"></li>')
        .append($('<span>').text(line.quantity + ' × ' + line.name))
        .append($('<span>').text(Gursha.euros(line.line_cents)))
        .appendTo($lines);
    });

    $('#summary-subtotal').text(Gursha.euros(cart.subtotal_cents));
    $('#summary-fee-label').text(cart.restaurant.distance_m === null ? 'Delivery' : 'Delivery · ' + Gursha.km(cart.restaurant.distance_m));
    $('#summary-fee').text(cart.fee_cents === null ? '—' : Gursha.euros(cart.fee_cents));
    $('#summary-total').text(Gursha.euros(cart.total_cents));
    $('#summary-eta').text(cart.restaurant.eta_minutes ? 'Arrives in about ' + cart.restaurant.eta_minutes + ' min' : '');

    const $problems = $('#summary-problems').empty();
    cart.problems.forEach(function (p) {
      $('<li>').text(p.message).appendTo($problems);
    });
    $problems.prop('hidden', cart.problems.length === 0);

    $pay.text('Pay ' + Gursha.euros(cart.total_cents)).prop('disabled', !cart.can_checkout);
  }

  function fill(prefill) {
    if (!prefill) {
      return;
    }
    ['address_line', 'city', 'postcode', 'phone', 'rider_notes'].forEach(function (name) {
      if (prefill[name]) {
        $('#' + name).val(prefill[name]);
      }
    });
  }

  function load() {
    return $.getJSON('/api/checkout').done(function (data) {
      if (data.cart.lines.length === 0 || !data.cart.restaurant) {
        show('checkout-empty');
        return;
      }
      if (!data.user) {
        show('checkout-guest');
        return;
      }
      if (data.user.role !== 'customer') {
        show('checkout-role');
        return;
      }
      $('#pin-label').text(data.location || 'not set');
      renderSummary(data.cart);
      fill(data.prefill);
      show('checkout-form');
    });
  }

  $form.on('submit', function (event) {
    event.preventDefault();
    $error.prop('hidden', true);
    if (!this.checkValidity()) {
      this.reportValidity();
      return;
    }
    $pay.prop('disabled', true).text('Paying…');

    Gursha.post('/api/orders', $form.serialize())
      .done(function (order) {
        $form.prop('hidden', true);
        $('#back-to-menu').prop('hidden', true);
        $('#checkout-title').text('Thank you');
        $('#done-ref').text('Order ' + order.ref);
        $('#done-text').text(order.restaurant + ' has your order. You paid ' + Gursha.euros(order.total_cents) + '.');
        show('checkout-done');
        Gursha.cart.refresh();
      })
      .fail(function (xhr) {
        $error.text(Gursha.errorMessage(xhr)).prop('hidden', false);
        if (xhr.status === 409) {
          load();
        } else {
          $pay.prop('disabled', false).text('Pay');
        }
      });
  });

  load();
});