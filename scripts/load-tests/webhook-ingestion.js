import http from 'k6/http';
import { check, sleep } from 'k6';
import crypto from 'k6/crypto';

export const options = {
  scenarios: {
    webhook_ingestion: {
      executor: 'ramping-vus',
      startVUs: 10,
      stages: [
        { duration: '10s', target: 50 },
        { duration: '20s', target: 100 },
        { duration: '10s', target: 0 },
      ],
      gracefulRampDown: '5s',
    },
  },
  thresholds: {
    http_req_duration: ['p(95)<30'], // 95% of requests must complete below 30ms
    http_req_failed: ['rate<0.01'],   // Error rate under 1%
  },
};

const BASE_URL = __ENV.API_BASE_URL || 'http://localhost:8080';
const WEBHOOK_SECRET = __ENV.WEBHOOK_SECRET || 'dev_webhook_secret_key_1234567890';

export default function () {
  const deliveryId = `del-${__VU}-${__ITER}-${Date.now()}`;
  const payload = JSON.stringify({
    action: 'opened',
    issue: {
      number: __ITER % 500 + 1,
      title: `Automated Load Test Issue ${__ITER}`,
    },
    repository: {
      id: 987654321,
      name: 'platform-core',
      full_name: 'nextrack/platform-core',
      owner: { login: 'nextrack' },
    },
    sender: {
      login: `load-tester-${__VU}`,
    },
  });

  // Calculate HMAC SHA-256 signature
  const signature = 'sha256=' + crypto.hmac('sha256', WEBHOOK_SECRET, payload, 'hex');

  const headers = {
    'Content-Type': 'application/json',
    'X-GitHub-Delivery': deliveryId,
    'X-GitHub-Event': 'issues',
    'X-Hub-Signature-256': signature,
  };

  const res = http.post(`${BASE_URL}/api/v1/integrations/github/webhooks`, payload, { headers });

  check(res, {
    'status is 202': (r) => r.status === 202,
    'latency under 30ms': (r) => r.timings.duration < 30,
  });

  sleep(0.05); // 50ms pacing between events per VU
}
