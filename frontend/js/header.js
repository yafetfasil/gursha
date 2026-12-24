'use strict';

$(function () {
  Gursha.me().done(function (user) {
    if (!user) {
      return;
    }
    const $actions = $('.nav-actions').empty();
    $('<span>', { 'class': 'nav-user' }).text(user.name).appendTo($actions);
    $('<button>', { type: 'button', 'class': 'nav-link nav-logout' })
      .text('Log out')
      .appendTo($actions)
      .on('click', function () {
        Gursha.post('/api/logout', {}).always(function () {
          window.location.href = 'index.html';
        });
      });
  });
});