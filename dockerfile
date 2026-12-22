FROM node:26
WORKDIR /usr/src/app 
COPY . .
RUN npm install
EXPOSE 8000
