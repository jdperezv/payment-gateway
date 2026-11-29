# Monitoreo de ventas en CloudWatch.
#
# La API escribe una línea JSON en formato Embedded Metric Format (EMF) por cada venta
# liquidada. CloudWatch la convierte en métricas del namespace CheckoutFlow/Sales
# y la misma línea se consulta con Logs Insights (ventas por producto, últimas ventas).

locals {
  sales_namespace = "CheckoutFlow/Sales"
  sales_dimension = ["Service", "checkout-api"]
  api_log_group   = aws_cloudwatch_log_group.api.name
  function_name   = aws_lambda_function.api.function_name
  dashboard_name  = "${var.project_name}-ventas"
  alarm_actions   = var.alarm_email == "" ? [] : [aws_sns_topic.alarms[0].arn]
}

resource "aws_cloudwatch_dashboard" "sales" {
  dashboard_name = local.dashboard_name

  dashboard_body = jsonencode({
    widgets = [
      {
        type   = "text"
        x      = 0
        y      = 0
        width  = 24
        height = 2
        properties = {
          markdown = "# Ventas del checkout\nCifras del rango de tiempo elegido arriba a la derecha. Ingresos en COP. Los pagos de sandbox cuentan como ventas de prueba."
        }
      },
      {
        type   = "metric"
        x      = 0
        y      = 2
        width  = 24
        height = 4
        properties = {
          title                = "Resumen del periodo"
          view                 = "singleValue"
          region               = var.aws_region
          stat                 = "Sum"
          setPeriodToTimeRange = true
          metrics = [
            [local.sales_namespace, "SalesApproved", local.sales_dimension[0], local.sales_dimension[1], { label = "Ventas aprobadas" }],
            [".", "SalesDeclined", ".", ".", { label = "Rechazadas" }],
            [".", "SalesFailed", ".", ".", { label = "Fallidas (error o anuladas)" }],
            [".", "UnitsSold", ".", ".", { label = "Unidades vendidas" }],
            [".", "RevenueCOP", ".", ".", { label = "Ingresos (COP)" }],
          ]
        }
      },
      {
        type   = "metric"
        x      = 0
        y      = 6
        width  = 12
        height = 7
        properties = {
          title   = "Ventas por hora"
          view    = "timeSeries"
          stacked = true
          region  = var.aws_region
          stat    = "Sum"
          period  = 3600
          metrics = [
            [local.sales_namespace, "SalesApproved", local.sales_dimension[0], local.sales_dimension[1], { label = "Aprobadas", color = "#2ca02c" }],
            [".", "SalesDeclined", ".", ".", { label = "Rechazadas", color = "#d62728" }],
            [".", "SalesFailed", ".", ".", { label = "Fallidas", color = "#ff7f0e" }],
          ]
        }
      },
      {
        type   = "metric"
        x      = 12
        y      = 6
        width  = 12
        height = 7
        properties = {
          title  = "Ingresos por hora (COP)"
          view   = "timeSeries"
          region = var.aws_region
          stat   = "Sum"
          period = 3600
          metrics = [
            [local.sales_namespace, "RevenueCOP", local.sales_dimension[0], local.sales_dimension[1], { label = "Ingresos" }],
          ]
        }
      },
      {
        type   = "metric"
        x      = 0
        y      = 13
        width  = 12
        height = 6
        properties = {
          title  = "Tasa de aprobación por hora (%)"
          view   = "timeSeries"
          region = var.aws_region
          stat   = "Sum"
          period = 3600
          yAxis  = { left = { min = 0, max = 100 } }
          metrics = [
            [{ expression = "100 * m1 / (m1 + m2 + m3)", label = "% aprobadas", id = "e1" }],
            [local.sales_namespace, "SalesApproved", local.sales_dimension[0], local.sales_dimension[1], { id = "m1", visible = false }],
            [".", "SalesDeclined", ".", ".", { id = "m2", visible = false }],
            [".", "SalesFailed", ".", ".", { id = "m3", visible = false }],
          ]
        }
      },
      {
        type   = "log"
        x      = 12
        y      = 13
        width  = 12
        height = 6
        properties = {
          title  = "Ventas por producto"
          region = var.aws_region
          view   = "table"
          query  = "SOURCE '${local.api_log_group}' | filter event = 'sale_settled' | stats sum(SalesApproved) as ventas, sum(UnitsSold) as unidades, sum(RevenueCOP) as ingresos_cop, sum(SalesDeclined) as rechazadas by productName | sort ingresos_cop desc"
        }
      },
      {
        type   = "log"
        x      = 0
        y      = 19
        width  = 24
        height = 7
        properties = {
          title  = "Últimas transacciones"
          region = var.aws_region
          view   = "table"
          query  = "SOURCE '${local.api_log_group}' | filter event = 'sale_settled' | fields @timestamp, reference, status, productName, quantity, totalCOP, cardBrand | sort @timestamp desc | limit 25"
        }
      },
      {
        type   = "metric"
        x      = 0
        y      = 26
        width  = 24
        height = 6
        properties = {
          title  = "Salud de la API (Lambda)"
          view   = "timeSeries"
          region = var.aws_region
          period = 300
          metrics = [
            ["AWS/Lambda", "Invocations", "FunctionName", local.function_name, { stat = "Sum", label = "Peticiones" }],
            [".", "Errors", ".", ".", { stat = "Sum", label = "Errores" }],
            [".", "Duration", ".", ".", { stat = "p95", label = "Duración p95 (ms)", yAxis = "right" }],
          ]
        }
      },
    ]
  })
}

# ---------- Alarmas ----------
# Se notifican por correo solo si se define alarm_email; si no, se ven en la consola.

resource "aws_sns_topic" "alarms" {
  count = var.alarm_email == "" ? 0 : 1
  name  = "${var.project_name}-alarmas"
}

resource "aws_sns_topic_subscription" "alarms_email" {
  count     = var.alarm_email == "" ? 0 : 1
  topic_arn = aws_sns_topic.alarms[0].arn
  protocol  = "email"
  endpoint  = var.alarm_email
}

resource "aws_cloudwatch_metric_alarm" "high_decline_rate" {
  alarm_name          = "${var.project_name}-rechazos-altos"
  alarm_description   = "Más de la mitad de los pagos de la última hora fueron rechazados o fallaron (con al menos 5 intentos)."
  comparison_operator = "GreaterThanThreshold"
  threshold           = 50
  evaluation_periods  = 1
  treat_missing_data  = "notBreaching"
  alarm_actions       = local.alarm_actions
  ok_actions          = local.alarm_actions

  metric_query {
    id          = "rate"
    expression  = "IF((m1 + m2 + m3) >= 5, 100 * (m2 + m3) / (m1 + m2 + m3), 0)"
    label       = "% rechazadas o fallidas"
    return_data = true
  }

  metric_query {
    id = "m1"
    metric {
      namespace   = local.sales_namespace
      metric_name = "SalesApproved"
      dimensions  = { Service = local.sales_dimension[1] }
      period      = 3600
      stat        = "Sum"
    }
  }

  metric_query {
    id = "m2"
    metric {
      namespace   = local.sales_namespace
      metric_name = "SalesDeclined"
      dimensions  = { Service = local.sales_dimension[1] }
      period      = 3600
      stat        = "Sum"
    }
  }

  metric_query {
    id = "m3"
    metric {
      namespace   = local.sales_namespace
      metric_name = "SalesFailed"
      dimensions  = { Service = local.sales_dimension[1] }
      period      = 3600
      stat        = "Sum"
    }
  }
}

resource "aws_cloudwatch_metric_alarm" "api_errors" {
  alarm_name          = "${var.project_name}-errores-api"
  alarm_description   = "La función de la API falló 5 o más veces en 5 minutos."
  namespace           = "AWS/Lambda"
  metric_name         = "Errors"
  dimensions          = { FunctionName = local.function_name }
  statistic           = "Sum"
  period              = 300
  evaluation_periods  = 1
  threshold           = 5
  comparison_operator = "GreaterThanOrEqualToThreshold"
  treat_missing_data  = "notBreaching"
  alarm_actions       = local.alarm_actions
  ok_actions          = local.alarm_actions
}
