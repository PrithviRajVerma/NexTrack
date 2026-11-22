import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  scenarios: {
    board_query: {
      executor: 'constant-vus',
      vus: 20,
      duration: '30s',
    },
  },
  thresholds: {
    http_req_duration: ['p(95)<200'], // 95% of board queries must resolve within 200ms
    http_req_failed: ['rate<0.01'],    // Under 1% error rate
  },
};

const BASE_URL = __ENV.API_BASE_URL || 'http://localhost:8080';
const PROJECT_ID = __ENV.PROJECT_ID || '11111111-1111-1111-1111-111111111111';
const AUTH_TOKEN = __ENV.AUTH_TOKEN || '';

export default function () {
  const headers = {
    'Accept': 'application/json',
  };

  if (AUTH_TOKEN) {
    headers['Authorization'] = `Bearer ${AUTH_TOKEN}`;
  }

  const res = http.get(`${BASE_URL}/api/v1/projects/${PROJECT_ID}/board`, { headers });

  check(res, {
    'status is 200': (r) => r.status === 200,
    'has columns': (r) => {
      try {
        const body = JSON.parse(r.body);
        return body.columns !== undefined;
      } catch (e) {
        return false;
      }
    },
    'latency under 200ms': (r) => r.timings.duration < 200,
  });

  sleep(0.2); // 200ms user think time
}
