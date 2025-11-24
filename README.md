# Scaling based on requests

## Task

- Find a scaling solution idea to scale out if requests exceeds 1000 in 1 hour and scale in if the number of requests went down below 1000

## Solution

- Used KEDA

---

## What is KEDA

- KEDA allows autoscaling for event driven Kubernetes workloads.
- **Example of events:** number of requests per second, messaging queue length or database load
- It integrates natively with Kubernetes components such as the Horizontal Pod Autoscaler to scale kubernetes resources

---

## How it works

- You define a `ScaledObject` CRD that defines the triggers and scaling behavior to scale target resources
- Define Triggers using `scalers`
- KEDA `scalers` send custom metrics from a specific event source like prometheus, ActiveMQ, Datadog, etc…
- When a Threshold is breached, The trigger is activated
- `HPA` scales your resources based on that metric using this algorithm below

![image.png](algorithm.png)

---

## How to deploy KEDA

### Add the official Helm Repository

```bash
helm repo add kedacore https://kedacore.github.io/charts  
helm repo update
```

### Install It

```bash
helm install keda kedacore/keda --namespace keda --create-namespace
```

---

## Example of a `ScaleObject`

- It targets a `deployment` called app-deployment
- The Scale gets triggered by a prometheus metric based on the `PromQL` query which fetches a metric of http requests within an hour.
- The trigger is activated if the number of requests averaged `0.278 req/s` within an hour which equals to `1000 req/h`
- Note that the threshold is defined based on the SLA and the type of workload that the application is expected.
- As the `rate` in `PromQL` only extract metrics with per second window

```yaml
apiVersion: keda.sh/v1alpha1
kind: ScaledObject
metadata:
  name: app-scaler
spec:
  scaleTargetRef:
    apiVersion:    apps/v1           
    kind:          Deployment
    name:          app-deployment
  pollingInterval:  60                                      # How often KEDA checks for triggers or pulls a metric value
  minReplicaCount:  1                                      
  maxReplicaCount:  10                                      
  triggers:
  - type: prometheus
    metadata:
      serverAddress: http://<prometheus-host>:9090
      query: sum(rate(http_requests_total{deployment="my-deployment"}[1h]))
      threshold: '0.278'                                     # If this value is exceeded, trigger is activated
```

- Create object: `kubectl apply -f scaledobject.yaml`

---

## Scaling Scenario

### First Polling Interval (Minute 0):

- Check avg requests last hour for metric: **0.15 req/s**
- Below threshold → **No scaling**
- Current pods: **1**

### Second Polling Interval (Minute 5):

- Check avg requests last hour for metric: **0.60 req/s**
- Above threshold → **Scale out based on algorithm**

```
desiredReplicas = ceil[1 × (0.60 / 0.278)]
                = ceil[2.16]
                = 3 pods
```

- **Scales out: 1 → 3 pods**

### Third Polling Interval (Minute 10):

- Check avg requests last hour for metric: **0.15 req/s**

```
desiredReplicas = ceil[3 × (0.15 / 0.278)]
                = ceil[1.62]
                = 2 pods
```

- **Scales in: 3 → 2 pods**

---

## Test by simulating traffic load

- Use `k6` to simulate traffic load
- Run `k6 run test.js`

### `test.js`

```jsx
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
  http.get('http://your-app-service/endpoint');
  sleep(1);
}
```

### What should happen

1. **Minutes 0-2**: Traffic ramps up → metric exceeds 0.278 req/s → **scales out**
2. **Minutes 2-12**: High traffic sustained → pods stay scaled out
3. **Minutes 12-14**: Traffic drops → metric falls below threshold → **scales in**
4. **Minutes 14-24**: Low traffic sustained → pods stay scaled in