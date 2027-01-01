FROM --platform=linux/amd64 public.ecr.aws/lambda/nodejs:24 AS build
WORKDIR /build
COPY package.json tsconfig.json ./
RUN npm install --include=dev --include=optional
COPY src ./src
RUN npm run build && npm prune --omit=dev --include=optional

FROM --platform=linux/amd64 public.ecr.aws/lambda/nodejs:24
COPY --from=build /build/node_modules ${LAMBDA_TASK_ROOT}/node_modules
COPY --from=build /build/dist/index.js ${LAMBDA_TASK_ROOT}/index.js
CMD ["index.handler"]
