# Export a causalnet nonlinear model to the browser game's portable format.
# Requires jsonlite; simulation itself uses causalnet.
write_game_model <- function(adj_matrix, params, S0 = NULL, title = 'My causal network',
                             labels = colnames(adj_matrix), file = 'network-model.json') {
  if (!requireNamespace('jsonlite', quietly = TRUE)) stop('Install jsonlite to export model files.')
  if (!is.matrix(adj_matrix) || !is.numeric(adj_matrix) || nrow(adj_matrix) != ncol(adj_matrix)) stop('adj_matrix must be a square numeric matrix.')
  n <- nrow(adj_matrix)
  if (n < 1 || n > 12) stop('The game supports 1–12 symptoms.')
  if (any(!is.finite(adj_matrix)) || any(abs(adj_matrix) > 2)) stop('Edge weights must be finite and between -2 and 2.')
  if (any(diag(adj_matrix) != 0)) stop('Set self-feedback through params$alpha_self; keep the matrix diagonal zero.')
  rn <- rownames(adj_matrix); cn <- colnames(adj_matrix)
  if (!is.null(rn) && !is.null(cn) && !identical(rn, cn)) stop('Rows and columns must use the same node order.')
  if (!is.null(cn) && anyDuplicated(cn)) stop('Node names must be unique.')
  ids <- if (!is.null(cn) && all(grepl('^[A-Za-z][A-Za-z0-9_]{0,31}$', cn))) cn else paste0('symptom_', seq_len(n))
  if (is.null(labels)) labels <- if (is.null(cn)) paste('Symptom', seq_len(n)) else cn
  if (!is.character(labels) || length(labels) != n || anyNA(labels) || any(!nzchar(trimws(labels))) || any(nchar(labels) > 50)) stop('Supply one name of 1–50 characters per symptom.')
  if (!is.character(title) || length(title) != 1 || is.na(title) || !nzchar(trimws(title)) || nchar(title) > 80) stop('Supply a model title of 1–80 characters.')
  checked <- function(x, lower, upper, label) {
    if (!is.numeric(x) || !length(x) || any(!is.finite(x))) stop(paste(label, 'must be numeric and finite.'))
    if (length(x) == 1) x <- rep(x, n)
    if (length(x) != n) stop(paste(label, 'must have length 1 or the number of symptoms.'))
    if (!is.null(names(x)) && !is.null(cn)) {
      if (anyDuplicated(names(x)) || !setequal(names(x), cn)) stop(paste(label, 'names must match the adjacency matrix.'))
      x <- x[match(cn, names(x))]
    }
    if (any(x < lower | x > upper)) stop(paste(label, 'must be between', lower, 'and', upper))
    as.numeric(x)
  }
  beta <- checked(params$beta, -5, 5, 'beta')
  alpha <- checked(params$alpha_self, -2, 2, 'alpha_self')
  delta <- checked(params$delta, 0, 20, 'delta')
  sigma <- checked(params$sigma, 0, .5, 'sigma')
  if (is.null(S0)) S0 <- rep(.92, n)
  initial <- checked(S0, 0, 1, 'S0')
  nodes <- lapply(seq_len(n), function(i) list(id = ids[i], label = trimws(labels[i]),
    beta = beta[i], alpha_self = alpha[i], delta = delta[i], sigma = sigma[i], initial = initial[i]))
  idx <- which(adj_matrix != 0, arr.ind = TRUE)
  edges <- lapply(seq_len(nrow(idx)), function(k) list(source = ids[idx[k, 1]], target = ids[idx[k, 2]], weight = adj_matrix[idx[k, 1], idx[k, 2]]))
  config <- list(schema = 'break-the-loop/causalnet-v1', equation = 'causalnet-nonlinear',
                 title = trimws(title), nodes = nodes, edges = edges)
  jsonlite::write_json(config, path = file, auto_unbox = TRUE, pretty = TRUE, digits = NA)
  invisible(config)
}
