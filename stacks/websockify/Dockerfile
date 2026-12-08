FROM python:3.12-alpine
RUN pip install --no-cache-dir websockify==0.13.0
EXPOSE 6080
CMD ["websockify", "0.0.0.0:6080", "windows7:5900"]
