<?php
/**
 * Release Version Definition
 * Kept separate from config/app.php so server-specific edits in config/app.php
 * never conflict during git pull.
 */
if (!defined('APP_LATEST_RELEASE_VERSION')) {
    define('APP_LATEST_RELEASE_VERSION', '20261216-v16');
}
if (!defined('APP_RELEASE_VERSION')) {
    define('APP_RELEASE_VERSION', APP_LATEST_RELEASE_VERSION);
}
