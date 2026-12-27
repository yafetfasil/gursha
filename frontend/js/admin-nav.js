'use strict';

// Admin section links, shared by every admin page. The current page is marked with aria-current.
$(function () {
  const SECTIONS = [
    { label: 'Dashboard', href: 'admin.html' },
    { label: 'Orders', href: 'admin-orders.html', also: ['admin-order.html'] },
    { label: 'Problems', href: 'admin-problems.html' },
    { label: 'Money', href: 'admin-money.html' },
    { label: 'Applications', href: 'admin-applications.html' },
    { label: 'Restaurants', href: 'admin-restaurants.html', also: ['admin-restaurant.html'] },
    { label: 'Users', href: 'admin-users.html' },
    { label: 'Activity', href: 'admin-activity.html' },
    { label: 'Settings', href: 'admin-settings.html' }
  ];
  const page = window.location.pathname.split('/').pop() || 'admin.html';
  const $nav = $('#admin-nav');
  SECTIONS.forEach(function (section) {
    const $link = $('<a class="admin-nav-link"></a>').attr('href', section.href).text(section.label);
    if (section.href === page || (section.also || []).indexOf(page) !== -1) {
      $link.attr('aria-current', 'page');
    }
    $nav.append($link);
  });
});