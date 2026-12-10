args <- commandArgs(trailingOnly = TRUE)
fixture_dir <- args[1]
source_dir <- Sys.getenv('CAUSALNET_SOURCE_DIR')
if (nzchar(source_dir)) {
  for (file in c('simulate_dynamics.R', 'specify_parameters.R', 'generate_directed_networks.R')) {
    source(file.path(source_dir, file))
  }
} else {
  library(causalnet)
}
A <- as.matrix(read.csv(file.path(fixture_dir, 'adj.csv'), header = FALSE))
p <- as.matrix(read.csv(file.path(fixture_dir, 'params.csv'), header = FALSE))
expected <- as.matrix(read.csv(file.path(fixture_dir, 'expected.csv'), header = FALSE))
params <- list(beta = p[1, ], alpha_self = p[2, ], delta = p[3, ], sigma = p[4, ])
# Independently written from the published equation; causalnet supplies the solver.
squared_update <- function(current, interaction, dt, beta, alpha_self, delta, sigma) {
  current * (1-current) * (beta + alpha_self*current + interaction*(1+delta*current^2)) * dt +
    sigma * sqrt(dt) * rnorm(length(current))
}
custom <- simulate_dynamics(A, params, t_max = 20, dt = .02, S0 = expected[1, ],
                           model_fn = squared_update, boundary = 'reflect', clamp = c(0, 1))
default <- simulate_dynamics(A, params, t_max = 20, dt = .02, S0 = expected[1, ],
                            model_type = 'nonlinear', boundary = 'reflect', clamp = c(0, 1))
err <- max(abs(custom-expected))
stopifnot(err < 1e-10)
cat('Custom squared model, 1000 steps: max absolute error', format(err, digits = 12), '\n')
cat('Package default versus squared model: max absolute difference',
    format(max(abs(default-expected)), digits = 12), '\n')
tri <- matrix(1, 3, 3); diag(tri) <- 0
nets <- generate_directed_networks(tri, allow_bidirectional = FALSE, show_progress = FALSE)
stopifnot(length(nets) == 8)
parameters <- get_sample_parameters(3, beta = -1, alpha_self = .3, delta = 9.5, sigma = 0)
trajectory <- simulate_dynamics(nets[[1]]*.2, parameters, t_max = 1, dt = .02, S0 = rep(.92, 3))
stopifnot(all(dim(trajectory) == c(51, 3)), all(is.finite(trajectory)))
cat('Dedicated-network check passed: eight directed variants; weighted simulation successful.\n')
