'use strict';

// Work areas (admin, restaurant, rider): a side panel on computers and a tab bar on phones.
$(function () {
  const $body = $('body');
  const ICONS = {
    dash: '<rect x="3.5" y="3.5" width="7" height="7" rx="2"/><rect x="13.5" y="3.5" width="7" height="7" rx="2"/><rect x="3.5" y="13.5" width="7" height="7" rx="2"/><rect x="13.5" y="13.5" width="7" height="7" rx="2"/>',
    orders: '<path d="M6 3.5h12v17l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>',
    problems: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
    money: '<circle cx="12" cy="12" r="8.5"/><path d="M15 8.5a4 4 0 1 0 0 7M8 11h5M8 13.5h5"/>',
    apps: '<path d="M4 13l2.5-8h11L20 13v6H4z"/><path d="M4 13h5l1 2h4l1-2h5"/>',
    restaurants: '<path d="M4 10l1.5-5.5h13L20 10"/><path d="M4 10a2.7 2.7 0 0 0 5.3 0 2.7 2.7 0 0 0 5.4 0 2.7 2.7 0 0 0 5.3 0"/><path d="M5.5 12v8.5h13V12M10 20.5v-5h4v5"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.6 3.3-5.5 6.5-5.5s5.7 1.9 6.5 5.5"/><path d="M16 4.8a3.5 3.5 0 0 1 0 6.4M18 14.8c1.9.7 3 2.4 3.5 5.2"/>',
    activity: '<path d="M3 12h4l3-7 4 14 3-7h4"/>',
    settings: '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>',
    menu: '<path d="M4 5.5c2.7-1 5.3-1 8 .7 2.7-1.7 5.3-1.7 8-.7v13c-2.7-1-5.3-1-8 .7-2.7-1.7-5.3-1.7-8-.7z"/><path d="M12 6.2v13.2"/>',
    hours: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    profile: '<rect x="3.5" y="5" width="17" height="14" rx="2.5"/><circle cx="12" cy="11" r="2.5"/><path d="M7.5 19c.8-2.3 2.4-3.5 4.5-3.5s3.7 1.2 4.5 3.5"/>',
    earnings: '<path d="M4 7.5h14.5a1.5 1.5 0 0 1 1.5 1.5v9.5a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18.5z"/><path d="M4 7.5 15 4l1 3.5M16 13.5h1.5"/>',
    deliver: '<path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/>',
    account: '<circle cx="12" cy="8.5" r="3.8"/><path d="M4.5 20.5c1-3.9 3.8-6 7.5-6s6.5 2.1 7.5 6"/>',
    more: '<circle cx="6" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="18" cy="12" r="1.3"/>',
    logout: '<path d="M14 4.5h4.5v15H14M10 8l-4 4 4 4M6 12h9"/>'
  };
  // tab: shown in the phone tab bar; the other sections go under "More".
  const AREAS = {
    admin: {
      label: 'Admin',
      items: [
        { icon: 'dash', label: 'Dashboard', short: 'Home', href: 'admin.html', tab: true },
        { icon: 'orders', label: 'Orders', href: 'admin-orders.html', also: ['admin-order.html'], tab: true },
        { icon: 'problems', label: 'Problems', href: 'admin-problems.html', badge: 'problems', tab: true },
        { icon: 'money', label: 'Money', href: 'admin-money.html', tab: true },
        { icon: 'apps', label: 'Applications', href: 'admin-applications.html', badge: 'applications' },
        { icon: 'restaurants', label: 'Restaurants', href: 'admin-restaurants.html', also: ['admin-restaurant.html'] },
        { icon: 'users', label: 'Users', href: 'admin-users.html' },
        { icon: 'activity', label: 'Activity', href: 'admin-activity.html' },
        { icon: 'settings', label: 'Settings', href: 'admin-settings.html' }
      ]
    },
    merchant: {
      label: 'Partner',
      items: [
        { icon: 'orders', label: 'Orders', href: 'merchant.html#orders', badge: 'orders', tab: true },
        { icon: 'menu', label: 'Menu', href: 'merchant.html#menu', tab: true },
        { icon: 'hours', label: 'Hours', href: 'merchant.html#hours', tab: true },
        { icon: 'profile', label: 'Profile', href: 'merchant.html#profile', tab: true },
        { icon: 'earnings', label: 'Earnings', href: 'earnings.html', tab: true }
      ]
    },
    rider: {
      label: 'Rider',
      items: [
        { icon: 'deliver', label: 'Deliver', href: 'rider.html', tab: true },
        { icon: 'earnings', label: 'Earnings', href: 'earnings.html', tab: true },
        { icon: 'account', label: 'Account', href: 'account.html', tab: true }
      ]
    }
  };
  const page = window.location.pathname.split('/').pop() || 'index.html';
  const $views = $('[data-view]');
  let built = false;

  function icon(name) {
    return '<svg class="side-icon" viewBox="0 0 24 24" aria-hidden="true">' + ICONS[name] + '</svg>';
  }

  function initials(name) {
    const words = String(name).trim().split(/\s+/).filter(Boolean);
    return words.length === 0 ? '?' : (words[0].charAt(0) + (words.length > 1 ? words[words.length - 1].charAt(0) : '')).toUpperCase();
  }

  // Restaurant page: one section at a time, chosen by the address hash (#orders by default).
  function currentView() {
    const wanted = window.location.hash.slice(1);
    return $views.filter('[data-view="' + wanted + '"]').length ? wanted : 'orders';
  }

  function isCurrent(item) {
    const parts = item.href.split('#');
    if (parts[0] !== page && (item.also || []).indexOf(page) === -1) {
      return false;
    }
    return parts.length === 1 || parts[1] === currentView();
  }

  function link(item, className, text) {
    return $('<a></a>').addClass(className).attr('href', item.href).attr('data-badge-for', item.badge || null)
      .append(icon(item.icon), $('<span class="side-label"></span>').text(text))
      .append(item.badge ? '<span class="side-badge" hidden></span>' : '');
  }

  function markCurrent() {
    $('.side-link, .tab-link, .more-link').not('.tab-more').each(function () {
      $(this).attr('aria-current', isCurrent($(this).data('item')) ? 'page' : null);
    });
    const inMore = $('.more-link[aria-current="page"]').length > 0;
    $('.tab-more').toggleClass('is-current', inMore);
  }

  function build(area) {
    if (built || !AREAS[area]) {
      return;
    }
    built = true;
    const config = AREAS[area];
    if (!$body.attr('data-area')) {
      $('.site-header .brand').attr('href', config.items[0].href).find('.brand-amharic').text(config.label);
    }
    $body.attr('data-area', area).addClass('has-side');

    const $side = $('<aside class="side-nav"></aside>');
    $('<a class="side-brand"></a>').attr('href', config.items[0].href)
      .append('<span class="side-brand-name">Gursha <span class="side-brand-amharic" lang="am">ጉርሻ</span></span>',
        $('<span class="side-brand-area"></span>').text(config.label).append(' <span class="online-dot side-status" hidden>Online</span>'))
      .appendTo($side);
    const $list = $('<nav class="side-list" aria-label="Sections"></nav>').appendTo($side);
    config.items.forEach(function (item) {
      link(item, 'side-link', item.label).data('item', item).appendTo($list);
    });
    $('<div class="side-foot"></div>')
      .append($('<a class="side-user" href="account.html"></a>')
        .append('<span class="side-avatar" aria-hidden="true"></span>', '<span class="side-name"></span>'))
      .append($('<button class="side-logout js-side-logout" type="button" aria-label="Log out"></button>').append(icon('logout')))
      .appendTo($side);

    const $tabs = $('<nav class="tab-bar" aria-label="Sections"></nav>');
    const rest = config.items.filter(function (item) { return !item.tab; });
    config.items.filter(function (item) { return item.tab; }).forEach(function (item) {
      link(item, 'tab-link', item.short || item.label).data('item', item).appendTo($tabs);
    });
    if (rest.length) {
      const $sheet = $('<dialog class="modal more-sheet" aria-labelledby="more-title"></dialog>')
        .append('<h2 id="more-title">More</h2>');
      const $more = $('<div class="more-list"></div>').appendTo($sheet);
      rest.forEach(function (item) {
        link(item, 'more-link', item.label).data('item', item).appendTo($more);
      });
      $('<div class="modal-actions"><button class="btn btn-secondary js-more-close" type="button">Close</button></div>').appendTo($sheet);
      $sheet.on('click', function (event) {
        if (event.target === this) {
          this.close();
        }
      });
      $sheet.on('click', '.js-more-close', function () { $sheet[0].close(); });
      $('<button class="tab-link tab-more" type="button" aria-haspopup="dialog"></button>')
        .append(icon('more'), '<span class="side-label">More</span>')
        .on('click', function () { $sheet[0].showModal(); })
        .appendTo($tabs);
      $body.append($sheet);
    }

    $side.attr('id', 'side-nav');
    $body.prepend($side).append($tabs);
    if (area === 'rider') {
      addMenuButton($side);
    }
    markCurrent();
    loadBadges(area);
    loadPhoto(area);
  }

  // Restaurant owners see their own cover photo at the top of the side panel, fading into the indigo.
  function showPhoto(src) {
    if (!src) {
      return;
    }
    let $photo = $('.side-photo');
    if ($photo.length === 0) {
      $photo = $('<img class="side-photo" alt="">').prependTo('.side-nav');
      $('.side-nav').addClass('has-photo');
    }
    $photo.attr('src', src);
  }

  function loadPhoto(area) {
    if (area !== 'merchant') {
      return;
    }
    $(document).on('merchant:cover-changed', function (event, src) { showPhoto(src); });
    if ($views.length) {
      $(document).on('merchant:loaded', function (event, data) { showPhoto(data.restaurant.image); });
    } else {
      $.getJSON('/api/merchant/restaurant').done(function (data) { showPhoto(data.restaurant.image); });
    }
  }

  // Phones without a tab bar open the side panel as a drawer from the menu button.
  function addMenuButton($side) {
    const $button = $('<button class="menu-btn" type="button" aria-label="Menu" aria-controls="side-nav" aria-expanded="false"></button>')
      .append('<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>');
    const $backdrop = $('<div class="side-backdrop" hidden></div>');
    function setOpen(open) {
      $body.toggleClass('side-open', open);
      $button.attr('aria-expanded', String(open));
      $backdrop.prop('hidden', !open);
      if (open) {
        $side.find('.side-link').first().trigger('focus');
      }
    }
    $button.on('click', function () { setOpen(!$body.hasClass('side-open')); });
    $backdrop.on('click', function () { setOpen(false); });
    $(document).on('keydown', function (event) {
      if (event.key === 'Escape' && $body.hasClass('side-open')) {
        setOpen(false);
        $button.trigger('focus');
      }
    });
    $('.site-header .nav').prepend($button).addClass('has-menu-btn');
    $body.append($backdrop);
  }

  function setBadge(key, count) {
    $('[data-badge-for="' + key + '"] .side-badge').text(count).prop('hidden', !count);
  }

  function loadBadges(area) {
    if (area === 'admin') {
      $.getJSON('/api/admin/dashboard').done(function (data) {
        setBadge('problems', data.open_problems);
        setBadge('applications', data.applications.merchant + data.applications.rider);
      });
    }
  }

  function showView() {
    const view = currentView();
    $views.each(function () {
      $(this).toggleClass('is-other-view', $(this).attr('data-view') !== view);
    });
    markCurrent();
  }

  if ($views.length) {
    showView();
    $(window).on('hashchange', function () {
      showView();
      window.scrollTo(0, 0);
    });
  }

  // New orders waiting for the restaurant, counted by the orders board.
  $(document).on('gursha:new-orders', function (event, count) {
    setBadge('orders', count);
  });

  // The header shares the logged-in user once it knows them.
  $(document).on('gursha:user', function (event, user) {
    if (!user || (user.role !== 'admin' && user.status !== 'active')) {
      return;
    }
    build($body.attr('data-area') || user.role);
    $('.side-avatar').text(initials(user.name));
    $('.side-name').text(user.name);
  });

  $(document).on('click', '.js-side-logout', function () {
    Gursha.post('/api/logout', {}).always(function () {
      window.location.href = 'index.html';
    });
  });

  build($body.attr('data-area'));
});