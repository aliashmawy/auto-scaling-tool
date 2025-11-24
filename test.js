import http from 'k6/http';
import { sleep } from 'k6';

export const options = {
  stages: [
    { duration: '2m', target: 100 },
    { duration: '10m', target: 100 },
    { duration: '2m', target: 5 },
    { duration: '10m', target: 5 },
  ],
};

export default function () {
  http.get('http://your-app-service/endpoint');  // Replace with your service URL
  sleep(1);
}