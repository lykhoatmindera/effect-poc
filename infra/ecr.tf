# ECR Repositories for Lambda container images

resource "aws_ecr_repository" "auth" {
  name                 = "notes-app/auth"
  image_tag_mutability = "MUTABLE"

  image_scanning_configuration {
    scan_on_push = true
  }

  lifecycle {
    prevent_destroy = false
  }
}

resource "aws_ecr_repository" "notes" {
  name                 = "notes-app/notes"
  image_tag_mutability = "MUTABLE"

  image_scanning_configuration {
    scan_on_push = true
  }

  lifecycle {
    prevent_destroy = false
  }
}

resource "aws_ecr_repository" "rss" {
  name                 = "notes-app/rss"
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
  for_each = {
    auth  = aws_ecr_repository.auth.name
    notes = aws_ecr_repository.notes.name
    rss   = aws_ecr_repository.rss.name
  }

  repository = each.value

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
output "ecr_auth_url" {
  value = aws_ecr_repository.auth.repository_url
}

output "ecr_notes_url" {
  value = aws_ecr_repository.notes.repository_url
}

output "ecr_rss_url" {
  value = aws_ecr_repository.rss.repository_url
}
