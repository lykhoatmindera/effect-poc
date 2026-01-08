# Lambda Functions with Container Image support

# IAM Role for Lambda
resource "aws_iam_role" "lambda_exec" {
  name = "notes-app-lambda-${var.environment}"

  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Action = "sts:AssumeRole"
        Effect = "Allow"
        Principal = {
          Service = "lambda.amazonaws.com"
        }
      }
    ]
  })
}

# Basic Lambda execution policy
resource "aws_iam_role_policy_attachment" "lambda_basic_execution" {
  role       = aws_iam_role.lambda_exec.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole"
}

# VPC access policy (for RDS connectivity)
resource "aws_iam_role_policy_attachment" "lambda_vpc_access" {
  role       = aws_iam_role.lambda_exec.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AWSLambdaVPCAccessExecutionRole"
}

# Auth Lambda
resource "aws_lambda_function" "auth" {
  function_name = "notes-app-auth-${var.environment}"
  role          = aws_iam_role.lambda_exec.arn
  package_type  = "Image"
  image_uri     = "${aws_ecr_repository.auth.repository_url}:latest"
  timeout       = 30
  memory_size   = 256

  environment {
    variables = {
      DATABASE_URL = var.database_url
      JWT_SECRET   = var.jwt_secret
      NODE_ENV     = "production"
    }
  }

  depends_on = [aws_ecr_repository.auth]
}

# Notes Lambda
resource "aws_lambda_function" "notes" {
  function_name = "notes-app-notes-${var.environment}"
  role          = aws_iam_role.lambda_exec.arn
  package_type  = "Image"
  image_uri     = "${aws_ecr_repository.notes.repository_url}:latest"
  timeout       = 30
  memory_size   = 256

  environment {
    variables = {
      DATABASE_URL = var.database_url
      JWT_SECRET   = var.jwt_secret
      NODE_ENV     = "production"
    }
  }

  depends_on = [aws_ecr_repository.notes]
}

# RSS Lambda
resource "aws_lambda_function" "rss" {
  function_name = "notes-app-rss-${var.environment}"
  role          = aws_iam_role.lambda_exec.arn
  package_type  = "Image"
  image_uri     = "${aws_ecr_repository.rss.repository_url}:latest"
  timeout       = 60
  memory_size   = 256

  environment {
    variables = {
      DATABASE_URL = var.database_url
      NODE_ENV     = "production"
    }
  }

  depends_on = [aws_ecr_repository.rss]
}

# Lambda Function URLs (for simpler HTTP access without API Gateway)
resource "aws_lambda_function_url" "auth" {
  function_name      = aws_lambda_function.auth.function_name
  authorization_type = "NONE"
}

resource "aws_lambda_function_url" "notes" {
  function_name      = aws_lambda_function.notes.function_name
  authorization_type = "NONE"
}

resource "aws_lambda_function_url" "rss" {
  function_name      = aws_lambda_function.rss.function_name
  authorization_type = "NONE"
}

# Outputs
output "auth_function_url" {
  value = aws_lambda_function_url.auth.function_url
}

output "notes_function_url" {
  value = aws_lambda_function_url.notes.function_url
}

output "rss_function_url" {
  value = aws_lambda_function_url.rss.function_url
}
