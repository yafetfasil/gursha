'use strict';

// Header: cart button (customers and guests) and the account menu (logged-in users).
$(function () {
  const $actions = $('.nav-actions');
  const isWorkArea = $('body').hasClass('theme-partner') || $('body').hasClass('theme-admin');
  const EARNINGS_ICONS = {
    rider: '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H17v3"/><path d="M4 7.5v10A1.5 1.5 0 0 0 5.5 19H19a1 1 0 0 0 1-1v-9a1 1 0 0 0-1-1H6.5A2.5 2.5 0 0 1 4 7.5z"/><path d="M20 11h-3.5a1.5 1.5 0 0 0 0 3H20"/></svg>',
    merchant: '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19h16"/><path d="M5 15l4.5-4.5 3.5 3L19 7"/><path d="M15 7h4v4"/></svg>'
  };
  const BAG_ICON = '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M5 8h14l-1.2 12H6.2z"/><path d="M9 8V6.5a3 3 0 0 1 6 0V8"/></svg>';

  const $cart = $('<button class="nav-cart" type="button" aria-haspopup="dialog" hidden></button>');
  let showCart = !isWorkArea && Boolean(Gursha.cart);
  let drawer = null;

  function initials(name) {
    const words = String(name).trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      return '?';
    }
    const first = words[0].charAt(0);
    const last = words.length > 1 ? words[words.length - 1].charAt(0) : '';
    return (first + last).toUpperCase();
  }

  function renderCart(cart) {
    const count = cart.lines.reduce(function (sum, line) { return sum + line.quantity; }, 0);
    if (!showCart) {
      $cart.prop('hidden', true);
      return;
    }
    $cart.empty().append(BAG_ICON).toggleClass('is-empty', count === 0).prop('hidden', false);
    if (count > 0) {
      $cart.append($('<span>').text(count))
        .attr('aria-label', 'Cart, ' + count + (count === 1 ? ' item, ' : ' items, ') + Gursha.euros(cart.total_cents));
    } else {
      $cart.attr('aria-label', 'Cart, empty');
    }
  }

  function menuLinks(user) {
    if (user.role === 'admin') {
      return [{ label: 'Dashboard', href: 'admin.html' }, { label: 'Applications', href: 'admin-applications.html' }];
    }
    if (user.role === 'merchant' || user.role === 'rider') {
      return user.status === 'active'
        ? [{ label: 'Dashboard', href: user.role + '.html' }, { label: 'Earnings', href: 'earnings.html' }]
        : [{ label: 'Application status', href: 'application-status.html' }];
    }
    return [{ label: 'Your orders', href: 'orders.html' }];
  }

  function buildAccountMenu(user) {
    const $wrap = $('<div class="account"></div>');
    const $button = $('<button class="account-btn" type="button" aria-haspopup="menu" aria-expanded="false" aria-controls="account-menu"></button>')
      .attr('aria-label', 'Account menu for ' + user.name)
      .text(initials(user.name));
    const $menu = $('<div class="account-menu" id="account-menu" role="menu" hidden></div>');

    $('<div class="account-menu-head" role="none"></div>')
      .append($('<p class="account-menu-name"></p>').text(user.name))
      .append($('<p class="account-menu-email"></p>').text(user.email))
      .appendTo($menu);

    menuLinks(user).concat([{ label: 'Change password', href: 'change-password.html' }]).forEach(function (link) {
      $('<a class="account-menu-item" role="menuitem"></a>').attr('href', link.href).text(link.label).appendTo($menu);
    });
    $('<button class="account-menu-item js-logout" type="button" role="menuitem">Log out</button>').appendTo($menu);

    $wrap.append($button, $menu);
    return $wrap;
  }

  // Menu button pattern: Enter/Space/ArrowDown opens, arrows move, Escape and outside clicks close.
  function wireMenu($wrap) {
    const $button = $wrap.find('.account-btn');
    const $menu = $wrap.find('.account-menu');
    const items = function () { return $menu.find('.account-menu-item'); };

    function open(focusFirst) {
      $menu.prop('hidden', false);
      $button.attr('aria-expanded', 'true');
      if (focusFirst) {
        items().first().trigger('focus');
      }
    }

    function close(returnFocus) {
      $menu.prop('hidden', true);
      $button.attr('aria-expanded', 'false');
      if (returnFocus) {
        $button.trigger('focus');
      }
    }

    $button.on('click', function () {
      if ($menu.prop('hidden')) {
        open(false);
      } else {
        close(false);
      }
    });

    $button.on('keydown', function (event) {
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        open(true);
      }
    });

    $menu.on('keydown', function (event) {
      const $items = items();
      const index = $items.index(document.activeElement);
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        const step = event.key === 'ArrowDown' ? 1 : -1;
        $items.eq((index + step + $items.length) % $items.length).trigger('focus');
      } else if (event.key === 'Escape') {
        close(true);
      } else if (event.key === 'Tab') {
        close(false);
      }
    });

    $(document).on('click', function (event) {
      if (!$wrap[0].contains(event.target)) {
        close(false);
      }
    });

    $menu.on('click', '.js-logout', function () {
      Gursha.post('/api/logout', {}).always(function () {
        window.location.href = 'index.html';
      });
    });
  }

  // Cart drawer: a modal <dialog> sliding in from the right.
  function buildDrawer() {
    const $dialog = $('<dialog class="cart-drawer" aria-labelledby="drawer-cart-title"></dialog>');
    $('<button class="drawer-close" type="button" aria-label="Close cart">×</button>')
      .on('click', function () { $dialog[0].close(); })
      .appendTo($dialog);
    $dialog.append(Gursha.cart.panel('drawer-cart-title'));
    // A click on the dimmed backdrop lands on the dialog element itself.
    $dialog.on('click', function (event) {
      if (event.target === this) {
        this.close();
      }
    });
    $('body').append($dialog);
    return $dialog[0];
  }

  $cart.on('click', function () {
    if (drawer === null) {
      drawer = buildDrawer();
    }
    drawer.showModal();
  });

  // One role per account (BR-1, BR-13): partner, rider and admin accounts stay in their own area.
  const CUSTOMER_PAGES = ['', 'index.html', 'restaurant.html', 'checkout.html', 'order.html', 'orders.html'];
  function homeFor(user) {
    if (user.role === 'admin') {
      return 'admin.html';
    }
    return user.status === 'active' ? user.role + '.html' : 'application-status.html';
  }

  Gursha.me().done(function (user) {
    const page = window.location.pathname.split('/').pop();
    // BR-94: after a password reset, the new password comes first (the API refuses everything else).
    if (user && user.must_change_password && page !== 'change-password.html') {
      window.location.replace('change-password.html');
      return;
    }
    if (user && user.role !== 'customer' && CUSTOMER_PAGES.indexOf(page) !== -1) {
      window.location.replace(homeFor(user));
      return;
    }
    if (user) {
      showCart = showCart && user.role === 'customer';
      const $account = buildAccountMenu(user);
      $actions.empty().append($cart);
      if ((user.role === 'merchant' || user.role === 'rider') && user.status === 'active') {
        $('<a class="nav-icon" href="earnings.html" aria-label="Earnings"></a>').append(EARNINGS_ICONS[user.role])
          .toggleClass('is-current', window.location.pathname.split('/').pop() === 'earnings.html')
          .appendTo($actions);
      }
      $actions.append($account);
      wireMenu($account);
    } else {
      $actions.prepend($cart);
    }
    if (showCart) {
      Gursha.cart.load();
    }
  });

  $(document).on('gursha:cart-changed', function (event, cart) {
    renderCart(cart);
  });
});