#!/bin/bash
# Usage: ./add-admin.sh <email> <user-pool-id> [region]
set -e

EMAIL=$1
POOL_ID=$2
REGION=${3:-us-east-1}

if [[ -z "$EMAIL" || -z "$POOL_ID" ]]; then
  echo "Usage: $0 <email> <user-pool-id> [region]"
  exit 1
fi

echo "Adding $EMAIL to admin group in $POOL_ID..."

aws cognito-idp admin-add-user-to-group \
  --user-pool-id "$POOL_ID" \
  --username "$EMAIL" \
  --group-name admin \
  --region "$REGION"

echo "Done. The user must sign out and sign back in for the group claim to appear in their token."
