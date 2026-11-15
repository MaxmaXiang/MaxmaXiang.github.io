---
title: 安装 WSL2
date: 2023-04-30 12:23:58
tags:
categories: 计算机
---

# 安装 WSL2

## 1. 电脑设置

### 1.1 虚拟化设置

![img](https://pic3.zhimg.com/80/v2-14dab23bc473ca60891773a86e675be2_1440w.webp)

### 1.2 系统设置

控制面板->程序->启用或关闭 windows 功能，开启 Windows 虚拟化和 Linux 子系统（WSL2)以及Hyper-V

勾选完成后，Windows11 会自己下载些东西，并提示你重启。等电脑彻底重启完以后，进行后续操作

打开Power Shell 以管理员命令输入下方代码：

```text
bcdedit /set hypervisorlaunchtype auto
```

## 2. 系统安装

**命令行**和**微软商店**哪个安装方式都可以，二选一即可。

使用PowerShell，以管理员权限启动，输入下方命令执行：

这个就是下载的是Ubuntu的系统镜像（需要访问github）

```text
wsl --install -d Ubuntu
```

如果报WslRegisterDistribution failed with error: 0x800701bc
Error: 0x800701bc WSL 2 ?????????????????? https://aka.ms/wsl2kernel这个错

需要下载https://wslstorestorage.blob.core.windows.net/wslblob/wsl_update_x64.msi然后安装（更新wsl内核）

