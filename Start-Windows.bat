@echo off
title SysLens - System Telemetry, Treemap ^& Optimizer
cd /d "%~dp0"
echo Starting SysLens Local Telemetry Server...
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0server.ps1"
