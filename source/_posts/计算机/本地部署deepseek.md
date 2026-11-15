---
title: 本地部署deepseek
date: 2025-03-10 12:23:58
tags:
categories: 计算机
---

# 本地部署deepseek

参考文档：[DeepSeek R1本地部署+知识库+联网搜索，终极版方案 - 知乎](https://zhuanlan.zhihu.com/p/23369668872)

## 运行deepseek

```sh
ollama run deepseek-r1:8b
```

以下是 **Ollama** 的常用命令及其功能的详细列表：

### 1. 服务管理
- **启动 Ollama 服务**：
  
  ```bash
  ollama serve
  ```
用于启动 Ollama 服务，以便运行模型和处理请求。
  
- **停止 Ollama 服务**：
  ```bash
  ollama stop
  ```
  停止正在运行的 Ollama 服务。

- **重启 Ollama 服务**：
  ```bash
  ollama restart
  ```
  重启 Ollama 服务。

### 2. 模型管理
- **拉取模型**：
  ```bash
  ollama pull <model-name>
  ```
  从模型库中下载模型。

- **运行模型**：
  ```bash
  ollama run <model-name>
  ```
  运行已下载的模型。

- **列出本地模型**：
  ```bash
  ollama list
  ollama ls
  ```
  查看已下载的模型列表。

- **删除模型**：
  ```bash
  ollama rm <model-name>
  ```
  删除本地模型。

- **复制模型**：
  ```bash
  ollama cp <source-model-name> <new-model-name>
  ```
  复制一个已存在的模型。

- **推送模型到注册表**：
  ```bash
  ollama push <model-name>
  ```
  将本地模型推送到模型注册表。

### 3. 模型信息
- **显示模型信息**：
  ```bash
  ollama show <model-name>
  ```
  查看特定模型的详细信息，例如模型名称、版本等。

- **查看模型的 Modelfile**：
  ```bash
  ollama show <model-name> --modelfile
  ```
  显示模型的 Modelfile。

- **查看模型的参数**：
  ```bash
  ollama show <model-name> --parameters
  ```
  显示模型的配置参数。

### 4. 其他命令
- **查看版本信息**：
  ```bash
  ollama -v
  ollama --version
  ```
  显示当前 Ollama 工具的版本信息。

- **更新 Ollama**：
  ```bash
  ollama update
  ```
  更新 Ollama 到最新版本。

- **查看日志**：
  ```bash
  ollama logs
  ```
  查看 Ollama 的日志信息。

- **清理缓存**：
  ```bash
  ollama clean
  ```
  清理 Ollama 的缓存。

- **帮助信息**：
  ```bash
  ollama --help
  ```
  查看所有可用命令。

这些命令可以帮助你更好地管理和使用 Ollama 的功能。