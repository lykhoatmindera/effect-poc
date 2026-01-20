# Lambda Configuration
# Dynamic configuration for all Lambda functions

locals {
  lambdas = {
    "auth-signup" = {
      memory   = 256
      timeout  = 30
      env_vars = ["DATABASE_URL", "JWT_SECRET"]
    }
    "auth-signin" = {
      memory   = 256
      timeout  = 30
      env_vars = ["DATABASE_URL", "JWT_SECRET"]
    }
    "notes-list" = {
      memory   = 256
      timeout  = 30
      env_vars = ["DATABASE_URL", "JWT_SECRET"]
    }
    "notes-create" = {
      memory   = 256
      timeout  = 30
      env_vars = ["DATABASE_URL", "JWT_SECRET"]
    }
    "notes-get" = {
      memory   = 256
      timeout  = 30
      env_vars = ["DATABASE_URL", "JWT_SECRET"]
    }
    "notes-update" = {
      memory   = 256
      timeout  = 30
      env_vars = ["DATABASE_URL", "JWT_SECRET"]
    }
    "notes-delete" = {
      memory   = 256
      timeout  = 30
      env_vars = ["DATABASE_URL", "JWT_SECRET"]
    }
    "rss-items" = {
      memory   = 256
      timeout  = 30
      env_vars = ["DATABASE_URL"]
    }
    "rss-sync" = {
      memory   = 256
      timeout  = 60
      env_vars = ["DATABASE_URL"]
    }
  }
}
