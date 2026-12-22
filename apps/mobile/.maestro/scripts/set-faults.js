// Tells the fault proxy (scripts/e2e-fault-proxy.mjs) which requests fail from
// here on. RULES is the JSON list of rules; without it every rule is cleared.
var url =
  (typeof MAESTRO_FAULT_PROXY_URL !== 'undefined' && MAESTRO_FAULT_PROXY_URL) ||
  'http://127.0.0.1:3101';
var response =
  typeof RULES !== 'undefined' && RULES
    ? http.post(url + '/__faults', { body: RULES })
    : http.delete(url + '/__faults');
if (response.status !== 204) throw new Error('fault proxy answered ' + response.status);
