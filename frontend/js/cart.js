'use strict';

// Cart state and panel, shared by the restaurant page and the header drawer.
Gursha.cart = (function () {
  let current = null;
  let loading = null;
  const panels = [];

  const PANEL_HTML =
    '<div class="cart-panel">' +
      '<h2 class="cart-title">Your order</h2>' +
      '<p class="cart-from"></p>' +
      '<ul class="cart-lines" hidden></ul>' +
      '<dl class="cart-sums" hidden>' +
        '<div><dt>Subtotal</dt><dd class="js-subtotal"></dd></div>' +
        '<div><dt>Delivery</dt><dd class="js-fee"></dd></div>' +
        '<div class="cart-total"><dt>Total</dt><dd class="js-total"></dd></div>' +
      '</dl>' +
      '<div class="cart-alert" role="status" hidden><ul class="cart-problems"></ul></div>' +
      '<p class="form-error" role="alert" hidden></p>' +
      '<button class="btn btn-primary btn-lg btn-block js-checkout" type="button" disabled>Go to checkout</button>' +
    '</div>';

  const LINE_HTML =
    '<li class="cart-line">' +
      '<div class="cart-line-info"><span class="cart-line-name"></span><span class="cart-line-note">Sold out</span></div>' +
      '<div class="qty">' +
        '<button class="qty-btn js-minus" type="button">−</button>' +
        '<span class="qty-value"></span>' +
        '<button class="qty-btn js-plus" type="button">+</button>' +
      '</div>' +
      '<span class="cart-line-price"></span>' +
    '</li>';

  function renderPanel($panel, data) {
    const hasLines = data.lines.length > 0;
    const $lines = $panel.find('.cart-lines').empty();

    $panel.find('.cart-from').text(hasLines && data.restaurant ? 'From ' + data.restaurant.name : 'Your cart is empty.');
    data.lines.forEach(function (line) {
      const $line = $(LINE_HTML);
      $line.attr('data-item', line.item_id).toggleClass('is-unavailable', !line.available);
      $line.find('.cart-line-name').text(line.name);
      $line.find('.qty-value').text(line.quantity);
      $line.find('.js-minus').attr('aria-label', 'Remove one ' + line.name);
      $line.find('.js-plus').attr('aria-label', 'Add one ' + line.name).prop('disabled', !line.available);
      $line.find('.cart-line-price').text(Gursha.euros(line.line_cents));
      $lines.append($line);
    });
    $lines.prop('hidden', !hasLines);

    $panel.find('.js-subtotal').text(Gursha.euros(data.subtotal_cents));
    $panel.find('.js-fee').text(data.fee_cents === null ? '—' : Gursha.euros(data.fee_cents));
    $panel.find('.js-total').text(Gursha.euros(data.total_cents));
    $panel.find('.cart-sums').prop('hidden', !hasLines);

    const $problems = $panel.find('.cart-problems').empty();
    data.problems.forEach(function (p) {
      $('<li>').text(p.message).appendTo($problems);
    });
    $panel.find('.cart-alert').prop('hidden', !hasLines || data.problems.length === 0);

    // The button names the first thing to fix; a missing address can be fixed from here.
    const first = data.problems[0];
    const needsAddress = Boolean(hasLines && first && first.code === 'no_address');
    $panel.find('.js-checkout')
      .text(!hasLines ? 'Browse restaurants' : (data.can_checkout || !first ? 'Go to checkout' : first.action))
      .toggleClass('js-needs-address', needsAddress)
      .toggleClass('js-browse', !hasLines)
      .prop('disabled', hasLines && !data.can_checkout && !needsAddress);
  }

  function update(data) {
    current = data;
    panels.forEach(function ($panel) {
      $panel.find('.form-error').prop('hidden', true);
      renderPanel($panel, data);
    });
    $(document).trigger('gursha:cart-changed', [data]);
  }

  function showError(message) {
    panels.forEach(function ($panel) {
      $panel.find('.form-error').text(message).prop('hidden', false);
    });
  }

  function load() {
    if (loading === null) {
      loading = $.getJSON('/api/cart').done(update);
    }
    return loading;
  }

  function quantityOf(itemId) {
    const line = current && current.lines.find(function (l) { return l.item_id === itemId; });
    return line ? line.quantity : 0;
  }

  // A dish from another restaurant fires "gursha:cart-conflict" for the page to handle.
  function setQuantity(itemId, quantity) {
    return Gursha.post('/api/cart/items', { item_id: itemId, quantity: quantity })
      .done(update)
      .fail(function (xhr) {
        const body = xhr.responseJSON || {};
        if (xhr.status === 409 && body.code === 'other_restaurant') {
          $(document).trigger('gursha:cart-conflict', [itemId, body]);
          return;
        }
        showError(Gursha.errorMessage(xhr));
      });
  }

  function refresh() {
    loading = null;
    return load();
  }

  function clear() {
    return Gursha.post('/api/cart/clear', {}).done(update);
  }

  function panel(titleId) {
    const $panel = $(PANEL_HTML);
    $panel.find('.cart-title').attr('id', titleId);
    $panel.on('click', '.js-plus, .js-minus', function () {
      const itemId = Number($(this).closest('.cart-line').attr('data-item'));
      setQuantity(itemId, quantityOf(itemId) + ($(this).hasClass('js-plus') ? 1 : -1));
    });
    $panel.on('click', '.js-checkout', function () {
      if ($(this).hasClass('js-browse')) {
        const onHome = /(^|\/)(index\.html)?$/.test(window.location.pathname);
        if (onHome) {
          $(this).closest('dialog').each(function () { this.close(); });
          $('#near-title').get(0)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        } else {
          window.location.href = 'index.html';
        }
        return;
      }
      if ($(this).hasClass('js-needs-address')) {
        $(this).closest('dialog').each(function () { this.close(); });
        $(document).trigger('gursha:open-address');
        return;
      }
      window.location.href = 'checkout.html';
    });
    panels.push($panel);
    if (current) {
      renderPanel($panel, current);
    }
    return $panel;
  }

  return { load: load, refresh: refresh, panel: panel, setQuantity: setQuantity, quantityOf: quantityOf, clear: clear };
})();