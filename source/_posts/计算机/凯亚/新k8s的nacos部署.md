---
title: 新k8s的nacos部署
date: 2025-11-19 12:23:58
tags:
categories: 计算机
---

# 新k8s的nacos部署

## 部署文件

```yaml
---
# Namespace
apiVersion: v1
kind: Namespace
metadata:
  name: nacos
---
# Secret for sensitive data
apiVersion: v1
kind: Secret
metadata:
  name: nacos-secret
  namespace: nacos
type: Opaque
data:
  mysql.password: "WGpreUBkYl8yMQ=="
  auth.token: "U2VjcmV0S2V5MDkyMzQ1Njc4OTAxMjM0NTY3ODkwMTIzNDU2Nzg5MDEyMzQ1Njc4OTAxMjM0NTY3ODk="
---
# ConfigMap for non-sensitive configuration
apiVersion: v1
kind: ConfigMap
metadata:
  name: nacos-cm
  namespace: nacos
data:
  mysql.host: "172.31.11.21"
  mysql.db.name: "nacos243"
  mysql.port: "3306"
  mysql.user: "root"
  nacos.replicas: "3"
  nacos.server.port: "8848"
  nacos.application.port: "8848"
  prefer.host.mode: "hostname"
  service.name: "nacos-headless"
  domain.name: "cluster.local"
---
# Headless Service for internal cluster communication
apiVersion: v1
kind: Service
metadata:
  name: nacos-headless
  namespace: nacos
  labels:
    app: nacos
spec:
  publishNotReadyAddresses: true
  ports:
    - port: 8848
      name: server
      targetPort: 8848
    - port: 9848
      name: client-rpc
      targetPort: 9848
    - port: 9849
      name: raft-rpc
      targetPort: 9849
    - port: 7848
      name: old-raft-rpc
      targetPort: 7848
  clusterIP: None
  selector:
    app: nacos
---
# External Service for external access (NodePort)
apiVersion: v1
kind: Service
metadata:
  name: nacos-external
  namespace: nacos
  labels:
    app: nacos
spec:
  type: NodePort
  ports:
    - port: 8848
      targetPort: 8848
      nodePort: 31848
      name: console
    - port: 9848
      targetPort: 9848
      nodePort: 31849
      name: client-rpc
    - port: 9849
      targetPort: 9849
      nodePort: 31850
      name: server-rpc
    - port: 7848
      targetPort: 7848
      nodePort: 31851
      name: old-raft-rpc
  selector:
    app: nacos
---
# StatefulSet for Nacos cluster
apiVersion: apps/v1
kind: StatefulSet
metadata:
  name: nacos
  namespace: nacos
spec:
  podManagementPolicy: Parallel
  serviceName: nacos-headless
  replicas: 3
  selector:
    matchLabels:
      app: nacos
  template:
    metadata:
      labels:
        app: nacos
      annotations:
        pod.alpha.kubernetes.io/initialized: "true"
    spec:
      affinity:
        podAntiAffinity:
          requiredDuringSchedulingIgnoredDuringExecution:
            - labelSelector:
                matchExpressions:
                  - key: "app"
                    operator: In
                    values:
                      - nacos
              topologyKey: "kubernetes.io/hostname"
      initContainers:
        - name: peer-finder-plugin-install
          image: 172.31.10.118/nacos/nacos-peer-finder-plugin:1.1
          imagePullPolicy: Always
          volumeMounts:
            - name: data
              mountPath: /home/nacos/plugins/peer-finder
              subPath: peer-finder
      containers:
        - name: nacos
          image: 172.31.10.118/nacos/nacos-server:v2.4.3
          imagePullPolicy: Always
          resources:
            requests:
              memory: "2Gi"
              cpu: "500m"
            limits:
              memory: "4Gi"
              cpu: "1000m"
          ports:
            - containerPort: 8848
              name: client-port
            - containerPort: 9848
              name: client-rpc
            - containerPort: 9849
              name: raft-rpc
            - containerPort: 7848
              name: old-raft-rpc
          env:
            - name: NACOS_REPLICAS
              valueFrom:
                configMapKeyRef:
                  name: nacos-cm
                  key: nacos.replicas
            - name: SERVICE_NAME
              valueFrom:
                configMapKeyRef:
                  name: nacos-cm
                  key: service.name
            - name: DOMAIN_NAME
              valueFrom:
                configMapKeyRef:
                  name: nacos-cm
                  key: domain.name
            - name: POD_NAMESPACE
              valueFrom:
                fieldRef:
                  apiVersion: v1
                  fieldPath: metadata.namespace
            - name: MYSQL_SERVICE_HOST
              valueFrom:
                configMapKeyRef:
                  name: nacos-cm
                  key: mysql.host
            - name: MYSQL_SERVICE_DB_NAME
              valueFrom:
                configMapKeyRef:
                  name: nacos-cm
                  key: mysql.db.name
            - name: MYSQL_SERVICE_PORT
              valueFrom:
                configMapKeyRef:
                  name: nacos-cm
                  key: mysql.port
            - name: MYSQL_SERVICE_USER
              valueFrom:
                configMapKeyRef:
                  name: nacos-cm
                  key: mysql.user
            - name: MYSQL_SERVICE_PASSWORD
              valueFrom:
                secretKeyRef:
                  name: nacos-secret
                  key: mysql.password
            - name: SPRING_DATASOURCE_PLATFORM
              value: "mysql"
            - name: NACOS_SERVER_PORT
              valueFrom:
                configMapKeyRef:
                  name: nacos-cm
                  key: nacos.server.port
            - name: NACOS_APPLICATION_PORT
              valueFrom:
                configMapKeyRef:
                  name: nacos-cm
                  key: nacos.application.port
            - name: PREFER_HOST_MODE
              valueFrom:
                configMapKeyRef:
                  name: nacos-cm
                  key: prefer.host.mode
            # 鉴权配置
            - name: NACOS_AUTH_ENABLE
              value: "true"
            - name: NACOS_AUTH_TOKEN_EXPIRE_SECONDS
              value: "18000"
            - name: NACOS_AUTH_TOKEN
              valueFrom:
                secretKeyRef:
                  name: nacos-secret
                  key: auth.token
            - name: NACOS_AUTH_CACHE_ENABLE
              value: "true"
            - name: NACOS_AUTH_IDENTITY_KEY
              value: "serverIdentity"
            - name: NACOS_AUTH_IDENTITY_VALUE
              value: "security"
            # JVM参数优化
            - name: JVM_XMS
              value: "1g"
            - name: JVM_XMX
              value: "1g"
            - name: JVM_XMN
              value: "512m"
            - name: JVM_MS
              value: "128m"
            - name: JVM_MMS
              value: "320m"
          volumeMounts:
            - name: data
              mountPath: /home/nacos/plugins/peer-finder
              subPath: peer-finder
            - name: data
              mountPath: /home/nacos/data
              subPath: data
            - name: data
              mountPath: /home/nacos/logs
              subPath: logs
  volumeClaimTemplates:
    - metadata:
        name: data
      spec:
        accessModes: [ "ReadWriteOnce" ]
        storageClassName: "longhorn"
        resources:
          requests:
            storage: 20Gi
```

