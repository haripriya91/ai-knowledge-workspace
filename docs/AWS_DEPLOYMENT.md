# AWS deployment options

This document analyses deployment choices for the current Angular/NestJS/PostgreSQL application. It does not create resources, publish the application or establish a hosting cost commitment.

## Current application requirements

- Angular builds to static browser assets; frontend API calls use same-origin `/api` paths.
- NestJS requires a Node 22 runtime/container, PostgreSQL, private S3 access and a Claude API key for new responses.
- Summary/chat use authenticated POST streaming with heartbeat events. Proxies must preserve streaming, Authorization headers, error status codes and the permitted upload size.
- Application usage/account limits are database-backed. HTTP throttle counters and single-flight generation sharing remain process-local.
- The repository already contains separate frontend/backend Dockerfiles and a development Compose stack. Development credentials, local volume assumptions and localhost origins are not deployment settings.

## Managed route without buying a domain

A candidate managed deployment is:

| Component | AWS service |
| --- | --- |
| Build/image registry | CI builds an image and pushes to Amazon ECR |
| Web application | Amazon ECS Express Mode, serving the Angular build and NestJS API under one HTTPS origin |
| Database | Private Amazon RDS PostgreSQL |
| Uploaded documents | Existing private S3 bucket or a dedicated production bucket |
| Configuration/access | Runtime IAM roles, secret storage and explicit service/database security groups |
| Operations | CloudWatch logs/health monitoring, database backups and billing/Claude spending limits |

ECS Express Mode supplies an AWS-managed HTTPS application URL. An owned domain is optional. To keep the current `/api` client contract, a production image can serve Angular static assets and NestJS from one Node application. That requires an explicit static asset/SPA route configuration excluding API paths, followed by streaming/upload tests. It is an adaptation to prepare, not a feature already included in the existing Dockerfiles.

ECS Express Mode provisions Fargate tasks, an Application Load Balancer and related networking. These resources, RDS, storage and logs have their own costs. A free AWS hostname does not make hosting free. Confirm account credits, the target region and a calculator estimate before selecting this route.

AWS App Runner closed to new customers on 30 April 2026; it is not the default recommendation for a new App Runner deployment.

## Lower-infrastructure-cost route

A single EC2 instance can run an HTTP reverse proxy, NestJS and PostgreSQL containers with encrypted persistent EBS storage. Use an instance role for S3, encrypted backups and restricted networking. This reduces the number of continuously billed services, but the operator owns OS patches, database recovery, capacity and host failure handling. A separate managed database remains preferable when budget and reliability requirements justify it.

Select a complete HTTPS architecture before publishing this route. A CloudFront AWS hostname can provide the browser-facing HTTPS address, but the origin connection and private networking must also be designed correctly; do not treat a public unencrypted origin or an exposed database as a finished configuration. CloudFront VPC origins can reach private EC2 origins; outbound Claude/article access from private subnets introduces an additional egress design and cost decision. An owned domain with an HTTPS reverse proxy is another option, with its own registration cost.

Lightsail virtual machines can offer predictable bundle pricing, but remain operator-managed hosts. Lightsail container services are a different product with an AWS HTTPS endpoint and separate resource/persistence constraints; their price must not be confused with the virtual-machine bundle.

## AWS account and cost checks

Review Billing and Cost Management for account plan, Credits, Free Tier and existing resources. Free-tier eligibility depends on account age/plan and remaining credits; existing AWS accounts are not automatically entitled to free compute/database hosting.

Estimate compute, persistent disk, database, backups, logs, network transfer, public IPv4 addresses and any load balancer/NAT resources in the intended region. Budget alerts notify; they are not a universal hard stop on AWS charges. Claude costs and the application generation budget are separate.

## Deployment sequence

1. Merge a tested application baseline and select the account/region/budget.
2. Prepare production container configuration, same-origin routing, secret access, network rules and stream timeouts.
3. Create a database backup and agree which accounts/private sources belong in production. Preserve prepared public source text, attribution and summaries so migration does not unnecessarily regenerate them.
4. Provision the selected resources and restore approved data. Apply checked-in Prisma migrations without resetting the database.
5. Set production JWT_SECRET, FRONTEND_URL, database connection, model/spending settings and correct trusted proxy networks. Use runtime IAM roles instead of embedding long-lived AWS credentials.
6. Configure HTTPS, health checks, private document/database access, backups and bounded log retention. Build immutable images outside a small runtime VM where possible.
7. Verify registration/privacy acknowledgement, login, two-account permissions, document/URL ingestion, notes, chat, saved study outputs, quotas and SSE through the actual public URL.
8. Confirm the Anthropic Console spending limit, review billing estimates and update the Privacy Notice with actual hosting/processing/retention details before opening access.

If CloudFront serves static Angular assets with a separate API origin, disable API caching and forward Authorization plus required methods/headers. SPA fallback rewriting must not convert API 401/403/404 responses into index.html. Use a separate frontend asset bucket from private uploaded documents, with origin access controls as appropriate.

## Official references

Checked 11 December 2026:

- ECS Express Mode: https://docs.aws.amazon.com/AmazonECS/latest/developerguide/express-service-overview.html
- Express Mode URL and startup: https://docs.aws.amazon.com/AmazonECS/latest/developerguide/express-service-getting-started.html
- App Runner availability: https://docs.aws.amazon.com/apprunner/latest/dg/apprunner-availability-change.html
- Private RDS access: https://docs.aws.amazon.com/AmazonRDS/latest/gettingstartedguide/security-public-private.html
- EC2 Free Tier: https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/ec2-free-tier-usage.html
- CloudFront HTTPS: https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/DownloadDistValuesGeneral.html
- CloudFront VPC origins: https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/private-content-vpc-origins.html
- CloudFront authenticated origins: https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/add-origin-custom-headers.html
- Lightsail pricing: https://aws.amazon.com/lightsail/pricing/
- Lightsail containers: https://docs.aws.amazon.com/lightsail/latest/userguide/amazon-lightsail-container-services.html
