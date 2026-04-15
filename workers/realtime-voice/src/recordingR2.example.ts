/**
 * Example `recording_config` fragment for RealtimeKit **create meeting** (or meeting PATCH)
 * to egress mixed audio to **R2** using the S3-compatible API.
 *
 * Set on the Worker as secret/env `RTK_RECORDING_CONFIG_JSON` (stringified object), or merge
 * into the JSON body of `POST .../meetings` per Cloudflare API docs.
 *
 * R2 credentials: create an R2 API token with Object Read & Write on the target bucket.
 * `region` for R2 S3 clients is conventionally `auto`. Some stacks expect `us-east-1` for signing;
 * align with Cloudflare’s RealtimeKit “aws” storage_config docs for your account.
 *
 * @see https://developers.cloudflare.com/api/resources/realtime_kit/subresources/meetings/methods/create/
 */
export const EXAMPLE_RTK_RECORDING_CONFIG_FOR_R2 = {
  audio_config: {
    channel: 'mono' as const,
    codec: 'AAC' as const,
    export_file: true,
  },
  file_name_prefix: 'circle-voice',
  realtimekit_bucket_config: { enabled: false },
  storage_config: {
    type: 'aws',
    bucket: 'YOUR_R2_BUCKET_NAME',
    access_key: 'YOUR_R2_ACCESS_KEY_ID',
    secret: 'YOUR_R2_SECRET_ACCESS_KEY',
    region: 'auto',
    /** Optional: path prefix inside the bucket */
    path: 'voice-recordings/',
  },
};
