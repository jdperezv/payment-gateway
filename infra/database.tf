# PostgreSQL administrado en RDS.
#
# Lambda corre fuera de una VPC (así puede llamar a la pasarela sin un NAT Gateway,
# que costaría ~USD 32/mes). Por eso RDS es accesible desde internet, protegido por:
#   - TLS obligatorio (rds.force_ssl = 1)
#   - contraseña aleatoria de 32 caracteres que solo vive en el estado de Terraform y en Lambda
#   - cifrado en reposo

data "aws_vpc" "default" {
  default = true
}

resource "random_password" "db" {
  length           = 32
  special          = true
  override_special = "!#$%^&*()-_=+[]{}<>:?"
}

resource "aws_security_group" "database" {
  name        = "${var.project_name}-db"
  description = "Acceso a PostgreSQL (solo TLS)"
  vpc_id      = data.aws_vpc.default.id

  ingress {
    description = "PostgreSQL desde Lambda (IPs dinamicas, conexion forzada a TLS)"
    from_port   = 5432
    to_port     = 5432
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }

  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }
}

resource "aws_db_parameter_group" "postgres" {
  name   = "${var.project_name}-postgres16"
  family = "postgres16"

  parameter {
    name         = "rds.force_ssl"
    value        = "1"
    apply_method = "pending-reboot"
  }
}

resource "aws_db_instance" "main" {
  identifier     = "${var.project_name}-db"
  engine         = "postgres"
  engine_version = "16"
  instance_class = var.db_instance_class

  allocated_storage = 20
  storage_type      = "gp3"
  storage_encrypted = true

  db_name  = "checkout"
  username = "checkout_admin"
  password = random_password.db.result

  parameter_group_name   = aws_db_parameter_group.postgres.name
  vpc_security_group_ids = [aws_security_group.database.id]
  publicly_accessible    = true

  backup_retention_period    = 1
  auto_minor_version_upgrade = true
  apply_immediately          = true

  # Ambiente de prueba: se puede destruir sin snapshot final.
  deletion_protection = false
  skip_final_snapshot = true
}
