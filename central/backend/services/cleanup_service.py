import asyncio
import os
import time
import logging
import config

async def retention_cleanup_loop():
    """Periodically removes files older than the retention limit."""
    while True:
        try:
            retention_seconds = config.RETENTION_DAYS_LIMIT * 86400
            now = time.time()
            
            # Target directories
            dirs = [config.INCIDENT_IMAGES_DIR, config.UPLOAD_DIR]
            
            for directory in dirs:
                if not directory.exists():
                    continue
                for file_path in directory.glob("*"):
                    if file_path.is_file() and file_path.name != ".gitkeep":
                        file_age = now - file_path.stat().st_mtime
                        if file_age > retention_seconds:
                            file_path.unlink()
                            logging.info(f"Deleted expired file: {file_path}")
                            
        except Exception as e:
            logging.error(f"Error in cleanup service: {e}")
            
        await asyncio.sleep(3600) # Run check every hour