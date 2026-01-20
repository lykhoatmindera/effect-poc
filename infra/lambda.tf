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

# Dynamic Lambda Functions
resource "aws_lambda_function" "lambdas" {
  for_each      = local.lambdas
  function_name = "notes-app-${each.key}-${var.environment}"
  role          = aws_iam_role.lambda_exec.arn
  package_type  = "Image"
  image_uri     = "${aws_ecr_repository.lambdas[each.key].repository_url}:latest"
  timeout       = each.value.timeout
  memory_size   = each.value.memory

  environment {
    variables = merge(
      { NODE_ENV = "production" },
      contains(each.value.env_vars, "DATABASE_URL") ? { DATABASE_URL = var.database_url } : {},
      contains(each.value.env_vars, "JWT_SECRET") ? { JWT_SECRET = var.jwt_secret } : {}
    )
  }

  depends_on = [aws_ecr_repository.lambdas]
}

# Lambda Function URLs (for simpler HTTP access without API Gateway)
resource "aws_lambda_function_url" "lambdas" {
  for_each           = local.lambdas
  function_name      = aws_lambda_function.lambdas[each.key].function_name
  authorization_type = "NONE"
}

# Outputs
output "lambda_function_urls" {
  description = "Lambda function URLs for all endpoints"
  value = {
    for key, _ in local.lambdas : key => aws_lambda_function_url.lambdas[key].function_url
  }
}
