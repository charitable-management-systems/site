// Contact form: validates in place, then posts to data-endpoint if one is set.
// Until a form endpoint exists, it opens the visitor's email app with the inquiry filled in.
(function () {
  var form = document.getElementById('contact-form');
  if (!form) return;
  var status = form.querySelector('.form__status');

  function setError(input, message) {
    var field = input.closest('.field');
    var existing = field.querySelector('.error');
    if (existing) existing.remove();
    input.removeAttribute('aria-invalid');
    input.removeAttribute('aria-describedby');
    if (!message) return;
    var p = document.createElement('p');
    p.className = 'error';
    p.id = input.id + '-error';
    p.textContent = message;
    field.appendChild(p);
    input.setAttribute('aria-invalid', 'true');
    input.setAttribute('aria-describedby', p.id);
  }

  function check(input) {
    var v = input.value.trim();
    if (input.required && !v) return 'Enter your ' + input.labels[0].textContent.toLowerCase() + '.';
    if (input.type === 'email' && v && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return 'Enter an email address like name@example.com.';
    if (input.type === 'tel' && v && v.replace(/\D/g, '').length < 10) return 'Enter a 10-digit phone number, or leave it blank.';
    return '';
  }

  var inputs = form.querySelectorAll('input[type="text"], input[type="email"], input[type="tel"], textarea');
  inputs.forEach(function (input) {
    input.addEventListener('blur', function () { if (input.value) setError(input, check(input)); });
  });

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var firstBad = null;
    inputs.forEach(function (input) {
      var msg = check(input);
      setError(input, msg);
      if (msg && !firstBad) firstBad = input;
    });
    if (firstBad) { firstBad.focus(); status.textContent = ''; return; }

    var data = new FormData(form);
    if (!data.get('sms_consent')) data.set('sms_consent', 'no');
    var endpoint = form.dataset.endpoint;

    if (endpoint) {
      status.textContent = 'Sending…';
      fetch(endpoint, { method: 'POST', body: data, headers: { Accept: 'application/json' } })
        .then(function (r) {
          if (!r.ok) throw new Error(r.status);
          form.reset();
          status.textContent = 'Inquiry sent. We’ll be in touch soon.';
        })
        .catch(function () {
          status.textContent = 'Your inquiry didn’t send. Try again, or call 630.428.2412.';
        });
      return;
    }

    var body = [
      'Name: ' + data.get('first_name') + ' ' + data.get('last_name'),
      'Email: ' + data.get('email'),
      'Cell phone: ' + (data.get('cell_phone') || '(not given)'),
      'Consents to text messages: ' + data.get('sms_consent'),
      '',
      data.get('message')
    ].join('\n');
    window.location.href = 'mailto:' + form.dataset.mailto +
      '?subject=' + encodeURIComponent('Website inquiry') +
      '&body=' + encodeURIComponent(body);
    status.textContent = 'Your email app should open with your inquiry ready to send.';
  });
})();
