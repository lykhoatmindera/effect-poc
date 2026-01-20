# ECR Repositories for Lambda container images

# Dynamic ECR Repositories
resource "aws_ecr_repository" "lambdas" {
  for_each             = local.lambdas
  name                 = "notes-app/${each.key}"
  image_tag_mutability = "MUTABLE"

  image_scanning_configuration {
    scan_on_push = true
  }

  lifecycle {
    prevent_destroy = false
  }
}

# Lifecycle policies to clean up old images
resource "aws_ecr_lifecycle_policy" "cleanup" {
  for_each   = local.lambdas
  repository = aws_ecr_repository.lambdas[each.key].name

  policy = jsonencode({
    rules = [
      {
        rulePriority = 1
        description  = "Keep last 5 images"
        selection = {
          tagStatus   = "any"
          countType   = "imageCountMoreThan"
          countNumber = 5
        }
        action = {
          type = "expire"
        }
      }
    ]
  })
}

# Outputs
output "ecr_repository_urls" {
  description = "ECR repository URLs for all Lambda images"
  value = {
    for key, _ in local.lambdas : key => aws_ecr_repository.lambdas[key].repository_url
  }
}
