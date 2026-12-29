import { getVercelOidcToken } from '@vercel/oidc';
import type { PoolConfig } from 'pg';

/**
 * Database connection on Vercel: Supabase, with no stored credentials.
 *
 * Vercel signs an OIDC token for every request that identifies this project and
 * environment. The `conexion-apps` function in Supabase verifies it and returns
 * the password of this app's own Postgres role. Production uses the `certigen`
 * schema; previews use `certigen_dev`, which holds no real data.
 */
const PROJECT_REF = 'sfudjjdsdfhyplknrglw';
const PASSWORD_URL = `https://${PROJECT_REF}.supabase.co/functions/v1/conexion-apps`;
const PASSWORD_TTL_MS = 10 * 60 * 1000;

/** True when the app runs on Vercel, where the database is Supabase. */
export const usesSupabase = Boolean(process.env.VERCEL_ENV);

export const databaseSchema =
  process.env.VERCEL_ENV === 'production' ? 'certigen' : 'certigen_dev';

let cached: { password: Promise<string>; expiresAt: number } | null = null;

async function requestPassword(): Promise<string> {
  const token = await getVercelOidcToken();
  const response = await fetch(PASSWORD_URL, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}` },
    cache: 'no-store',
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) {
    throw new Error(`Supabase refused the database password (${response.status})`);
  }
  const { clave } = (await response.json()) as { clave: string };
  return clave;
}

/** Password of the app's role. A failed request is not cached. */
export function databasePassword(): Promise<string> {
  if (!cached || cached.expiresAt < Date.now()) {
    const entry = { password: requestPassword(), expiresAt: Date.now() + PASSWORD_TTL_MS };
    cached = entry;
    entry.password.catch(() => {
      if (cached === entry) cached = null;
    });
  }
  return cached.password;
}

/** Public CA that signs Supabase database certificates (Supabase Root 2021 CA). Not a secret. */
const SUPABASE_ROOT_CA = `-----BEGIN CERTIFICATE-----
MIIDxDCCAqygAwIBAgIUbLxMod62P2ktCiAkxnKJwtE9VPYwDQYJKoZIhvcNAQEL
BQAwazELMAkGA1UEBhMCVVMxEDAOBgNVBAgMB0RlbHdhcmUxEzARBgNVBAcMCk5l
dyBDYXN0bGUxFTATBgNVBAoMDFN1cGFiYXNlIEluYzEeMBwGA1UEAwwVU3VwYWJh
c2UgUm9vdCAyMDIxIENBMB4XDTIxMDQyODEwNTY1M1oXDTMxMDQyNjEwNTY1M1ow
azELMAkGA1UEBhMCVVMxEDAOBgNVBAgMB0RlbHdhcmUxEzARBgNVBAcMCk5ldyBD
YXN0bGUxFTATBgNVBAoMDFN1cGFiYXNlIEluYzEeMBwGA1UEAwwVU3VwYWJhc2Ug
Um9vdCAyMDIxIENBMIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAqQXW
QyHOB+qR2GJobCq/CBmQ40G0oDmCC3mzVnn8sv4XNeWtE5XcEL0uVih7Jo4Dkx1Q
DmGHBH1zDfgs2qXiLb6xpw/CKQPypZW1JssOTMIfQppNQ87K75Ya0p25Y3ePS2t2
GtvHxNjUV6kjOZjEn2yWEcBdpOVCUYBVFBNMB4YBHkNRDa/+S4uywAoaTWnCJLUi
cvTlHmMw6xSQQn1UfRQHk50DMCEJ7Cy1RxrZJrkXXRP3LqQL2ijJ6F4yMfh+Gyb4
O4XajoVj/+R4GwywKYrrS8PrSNtwxr5StlQO8zIQUSMiq26wM8mgELFlS/32Uclt
NaQ1xBRizkzpZct9DwIDAQABo2AwXjALBgNVHQ8EBAMCAQYwHQYDVR0OBBYEFKjX
uXY32CztkhImng4yJNUtaUYsMB8GA1UdIwQYMBaAFKjXuXY32CztkhImng4yJNUt
aUYsMA8GA1UdEwEB/wQFMAMBAf8wDQYJKoZIhvcNAQELBQADggEBAB8spzNn+4VU
tVxbdMaX+39Z50sc7uATmus16jmmHjhIHz+l/9GlJ5KqAMOx26mPZgfzG7oneL2b
VW+WgYUkTT3XEPFWnTp2RJwQao8/tYPXWEJDc0WVQHrpmnWOFKU/d3MqBgBm5y+6
jB81TU/RG2rVerPDWP+1MMcNNy0491CTL5XQZ7JfDJJ9CCmXSdtTl4uUQnSuv/Qx
Cea13BX2ZgJc7Au30vihLhub52De4P/4gonKsNHYdbWjg7OWKwNv/zitGDVDB9Y2
CMTyZKG3XEu5Ghl1LEnI3QmEKsqaCLv12BnVjbkSeZsMnevJPs1Ye6TjjJwdik5P
o/bKiIz+Fq8=
-----END CERTIFICATE-----
`;

/** Supabase on Vercel; the Postgres of `DATABASE_URL` everywhere else. */
export function databaseConfig(): PoolConfig {
  if (!usesSupabase) {
    if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not set');
    return { connectionString: process.env.DATABASE_URL };
  }
  return {
    host: 'aws-0-us-west-2.pooler.supabase.com',
    port: 6543,
    database: 'postgres',
    user: `${databaseSchema}_app.${PROJECT_REF}`,
    password: databasePassword,
    ssl: { ca: SUPABASE_ROOT_CA },
    max: 3,
    idleTimeoutMillis: 10_000,
  };
}
