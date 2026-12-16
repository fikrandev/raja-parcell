<?php
/**
 * Release Version Definition
 * Separated from config/app.php so server-specific config overrides
 * do not conflict with release bumps during git pull.
 */
if (!defined('APP_RELEASE_VERSION')) {
    define('APP_RELEASE_VERSION', '20261216-v15');
}
