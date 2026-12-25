'use strict';

// Application status for merchants and riders (BR-7): pending, rejected with the reason, or approved.
$(function () {
  const dateFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

  $.getJSON('/api/application')
    .done(function (app) {
      const what = app.restaurant || 'your application';
      const submitted = dateFormat.format(new Date(app.submitted_on + 'T12:00:00'));

      if (app.status === 'pending') {
        $('#status-title').text('Application received');
        $('#status-text').text('Thanks, ' + app.name + '. We’re reviewing ' + what +
          ', sent on ' + submitted + '. As soon as it’s approved you can set up your menu and opening hours.');
      } else if (app.status === 'rejected') {
        $('#status-title').text('Application not approved');
        $('#status-text').text('We’re sorry, ' + app.name + '. We couldn’t approve ' + what + ' this time.');
        if (app.reason) {
          $('#status-reason-text').text(app.reason);
          $('#status-reason').prop('hidden', false);
        }
      } else {
        $('#status-title').text('You’re approved');
        $('#status-text').text('Welcome to Gursha, ' + app.name + '.');
        $('#status-next').attr('href', Gursha.safePage(app.next_page)).prop('hidden', false);
      }
    })
    .fail(function (xhr) {
      if (xhr.status === 401) {
        window.location.href = 'login.html';
        return;
      }
      $('#status-title').text('Something went wrong');
      $('#status-text').text(Gursha.errorMessage(xhr));
    });
});