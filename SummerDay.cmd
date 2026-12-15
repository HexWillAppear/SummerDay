@echo off
setlocal
cd /d "%~dp0"
title SummerDay
if exist "%ProgramData%\anaconda3\envs\summerday\python.exe" (
  "%ProgramData%\anaconda3\envs\summerday\python.exe" -m pipeline.main serve --open
) else if exist "%UserProfile%\miniconda3\envs\summerday\python.exe" (
  "%UserProfile%\miniconda3\envs\summerday\python.exe" -m pipeline.main serve --open
) else (
  call conda run --no-capture-output -n summerday python -m pipeline.main serve --open
)
if errorlevel 1 (
  echo Check the local setup instructions in README.md.
  pause
)
