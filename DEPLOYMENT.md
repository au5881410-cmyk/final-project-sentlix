# SentinelX Deployment Guide

SentinelX is designed to be cloud-agnostic. Because it is fully Dockerized, you can deploy it to **AWS, Azure, GCP, Render, Railway, Vercel, or DigitalOcean** with ease.

## 1. Environment Variables

The most important configuration is ensuring the Frontend knows where the Backend is located.
When deploying the **Frontend**, you MUST set the following environment variable:
`NEXT_PUBLIC_API_URL=https://your-backend-url.com`

The frontend defaults to `http://localhost:8000` for local development. Set the URL at build time for deployed frontend builds.

The first registered account becomes the account for the installation; public self-registration closes afterwards. Existing users can still sign in. API sessions expire after 12 hours, and existing users must sign in again after this upgrade. All authenticated users share access to the same dashboard and audit data; roles and per-user isolation are not implemented.

For GitHub webhooks, set `GITHUB_WEBHOOK_SECRET` on the backend and configure the same secret in GitHub. The pipeline webhook accepts a valid GitHub SHA-256 signature or a signed-in user's bearer token. Other API endpoints require a bearer session. Use HTTPS for deployed installations.

Pipeline scans use Bandit on backend Python code, pip-audit on installed backend Python packages, Gitleaks on backend source, and Trivy on backend container configuration. The backend Docker image includes all four scanners. For a local virtual environment, install `backend/requirements.txt` and make the Gitleaks and Trivy binaries available on `PATH`. pip-audit needs network access to PyPI's advisory service. The pipeline records an incomplete result if a check cannot finish and no check reports a failure. Scans use the deployed backend checkout and environment. The commit named in a GitHub webhook identifies the trigger.

---

## 2. Deployment Strategies

### Option A: PaaS (Vercel + Render/Railway) - *Recommended for FYP*
This is the easiest and fastest way to deploy for a demonstration.

1. **Backend (Render / Railway)**
   - Connect your GitHub repository to [Render](https://render.com) or [Railway](https://railway.app).
   - Point the root directory to `backend/`.
   - The platform will automatically detect the `Dockerfile` and build it.
   - It will give you a public URL (e.g., `https://sentinelx-api.onrender.com`).
   - *(Note on SQLite: On Render/Railway, the local SQLite database will be wiped on every deployment. For an FYP demo, this is usually acceptable since the `seed.py` and `on_startup` hooks automatically regenerate the mock data! If you need persistence, swap the SQLite connection string in `backend/app/database.py` to a managed PostgreSQL database like Neon or Supabase).*

2. **Frontend (Vercel)**
   - Connect your GitHub repository to [Vercel](https://vercel.com).
   - Set the Framework Preset to **Next.js**.
   - Set the Root Directory to `frontend/`.
   - In Environment Variables, add `NEXT_PUBLIC_API_URL` and set it to your Backend URL (e.g., `https://sentinelx-api.onrender.com`).
   - Click Deploy.

### Option B: VPS / Cloud Instance (AWS EC2, Azure VM, DigitalOcean Droplet)
If you want to run everything on a single virtual machine using Docker Compose.

1. Provision an Ubuntu VM on AWS, Azure, or DigitalOcean.
2. Install Docker and Docker Compose.
3. Clone your repository.
4. Run:
   ```bash
   docker-compose up -d --build
   ```
5. The frontend will be available on port 3000, and the backend on port 8000. Use Nginx to map domain names and add SSL.

### Option C: Managed Containers (AWS ECS, Azure Container Apps, Google Cloud Run)
For enterprise-grade scalability.

1. Push the `frontend/Dockerfile` and `backend/Dockerfile` to a container registry (AWS ECR, DockerHub, or GitHub Packages).
2. Deploy the backend image to AWS ECS Fargate or Google Cloud Run.
3. Deploy the frontend image, passing the backend URL as a build argument (`NEXT_PUBLIC_API_URL`).

## Reading scan results

The security audit dashboard counts stored observations from the selected run, including resolved records. The comparison uses the previous eight-stage report for the same target and matches observations by exact target and title. Differences in scan depth or skipped checks can change these counts. The **This run only** filter shows all observations for the current run. The default view shows the 100 most recent across runs.

Bandit reports low or medium findings and suppressed tests as warnings. A high finding fails the check. Missing coverage, invalid report totals and scanner failures are surfaced separately. The pipeline's overall status prioritizes failures over incomplete checks. Review the individual stage reasons even when a run has already failed.

### Read-only AWS assessment

The backend uses one configured AWS account per deployment. S3 general-purpose bucket and IAM checks cover the account. EC2 security groups and EBS volumes use the selected region. The region comes from `AWS_REGION`, then the SDK configuration, then `us-east-1`. Supply credentials through the backend's AWS SDK credential chain, such as a workload role or a local profile. The scanner skips EC2 instance metadata unless you explicitly set `AWS_EC2_METADATA_DISABLED=false` on the backend.

| Check | Required read actions |
| --- | --- |
| Bucket Block Public Access and versioning | `s3:ListAllMyBuckets`, `s3:GetBucketPublicAccessBlock`, `s3:GetBucketVersioning` |
| TCP ingress for SSH and RDP, EBS encryption | `ec2:DescribeSecurityGroups`, `ec2:DescribeVolumes` |
| Console MFA and root access keys | `iam:ListUsers`, `iam:GetLoginProfile`, `iam:ListMFADevices`, `iam:GetAccountSummary` |

The S3 finding describes the four bucket-level settings. Effective access also depends on [account and organization controls](https://docs.aws.amazon.com/AmazonS3/latest/userguide/access-control-block-public-access.html). Security group findings describe [ingress permissions](https://docs.aws.amazon.com/AWSEC2/latest/APIReference/API_IpPermission.html). They do not demonstrate that a service is reachable.

A complete assessment replaces the last complete inventory, including when it returns zero findings. Incomplete attempts display the coverage gaps and any partial evidence separately. The score and open counts retain the last complete inventory. Records from versions without coverage metadata remain visible as unverified until the first complete scan. **Mark resolved** changes SentinelX tracking only. A later complete scan reopens configurations that still match a rule.

### Evaluating the threat detector

The Threats page reads the loaded forest’s feature weights, class labels and tree count. Accuracy stays unmeasured until you supply independently labeled flows. The bundled detector was trained on generated data. Its confidence on a prediction cannot establish accuracy on production traffic.

In **Threats**, select **Evaluate CSV**, choose a UTF-8 file and select **Run evaluation**. The authenticated backend processes the file in memory. It keeps no uploaded file or results, records the request status in the audit log and returns aggregate scores to the open page. **Clear upload results** returns to the server’s configured sample, if available.

To provide a shared sample for all users, set the backend environment variable `SENTINELX_EVALUATION_CSV` to a local UTF-8 CSV path. In a container, mount the file read-only and use its path inside the container. Keep it outside the repository and image. Use this header and include only these six fields.

```csv
packet_size,duration,failed_logins,unique_ports_accessed,bytes_sent,label
```

Use packet size and transfer volume in bytes, duration in seconds and nonnegative integer counts for logins and ports. Use labels `Normal`, `Port Scan`, `Brute Force` or `DoS`. Include benign flows as well as attacks to measure both false alarms and misses. The file limit is 16 MiB and 100,000 rows. Invalid data disables the evaluation until corrected. The backend caches aggregate results by model and file metadata. Refresh the Threats page after replacing the file. The same header, limits and validation apply to uploads.

Accuracy requires an exact class match. The confusion matrix shows the actual class by row and predicted class by column. Macro precision, recall and F1 weight each class present in labels or predictions equally. A false alarm is a benign flow classified as an attack. A missed attack is an attack classified as normal. Average time per flow measures batch prediction time divided by the number of flows. Evaluation leaves the trained model and event history unchanged.

### Running the offline regression suite

Run `python -m pytest -q tests` from `backend/` with the project environment active and pytest installed. The tests use temporary databases and fixture responses, and block outbound Python socket connections. From `frontend/`, run `node --test --test-isolation=none tests/*.test.*` with Node 24 and `npm run build` to check the dashboard.
