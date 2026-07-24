## account
access_token_expires_at
id *[primary key]
account_id
provider_id
access_token
refresh_token
id_token
refresh_token_expires_at
scope
password
created_at
updated_at
user

## device
latitude
id
model_name
version
longitude
mcc
mnc
created_at
updated_at
telemetry_v1s
user_devices

## session
expires_at
id
token
created_at
updated_at
ip_address
user_agent
impersonated_by
user

## telemetry_v1
carbon_dioxide_level
id
methane_level
water_level
soil_moisture_level
battery_level
battery_voltage
status
methane_raw
soil_moisture_raw
created_at
device

## user
created_at
id
name
email
email_verified
image
updated_at
role
banned
ban_reason
ban_expires
accounts
sessions
user_devices

## user_device
created_at
id
updated_at
user
device

## verification
expires_at
id
identifier
value
created_at
updated_at