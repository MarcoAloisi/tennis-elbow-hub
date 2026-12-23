"""Match analysis API endpoints.

Provides endpoints for uploading and analyzing match log HTML files.
"""

from typing import List

from fastapi import APIRouter, Request, UploadFile, Body, File

from app.core.limiter import limiter
from app.core.logging import get_logger
from app.core.security import sanitize_filename, validate_upload_file
from app.models.match_stats import MatchAnalysisResponse
from app.services.analyzer import process_uploaded_file
from app.services.ai_service import analyze_match

logger = get_logger("api.match_analysis")
router = APIRouter(prefix="/analysis", tags=["Match Analysis"])


@router.post(
    "/upload",
    response_model=MatchAnalysisResponse,
    summary="Upload and analyze match log",
    description="Upload an HTML match log file and receive parsed statistics.",
)
@limiter.limit("10/minute")
async def upload_match_log(request: Request, file: UploadFile) -> MatchAnalysisResponse:
    """Upload and analyze a match log HTML file.

    Args:
        file: The uploaded HTML file.

    Returns:
        Parsed match statistics or error details.
    """
    # Validate the uploaded file
    content = await validate_upload_file(file)

    # Sanitize filename
    safe_filename = sanitize_filename(file.filename or "unknown.html")

    logger.info(f"Processing uploaded file: {safe_filename} ({len(content)} bytes)")

    # Process and analyze the file
    result = await process_uploaded_file(content, safe_filename)

    return result


@router.post(
    "/upload-multiple",
    response_model=MatchAnalysisResponse,
    summary="Upload and analyze multiple match logs",
    description="Upload multiple HTML match log files and receive combined parsed statistics.",
)
@limiter.limit("10/minute")
async def upload_multiple_match_logs(
    request: Request, files: List[UploadFile] = File(...)
) -> MatchAnalysisResponse:
    """Upload and analyze multiple match log HTML files.

    Args:
        files: List of uploaded HTML files.

    Returns:
        Combined parsed match statistics or error details.
    """
    all_matches = []
    filenames = []
    errors = []

    for file in files:
        try:
            content = await validate_upload_file(file)
            safe_filename = sanitize_filename(file.filename or "unknown.html")
            filenames.append(safe_filename)

            logger.info(
                f"Processing uploaded file: {safe_filename} ({len(content)} bytes)"
            )

            result = await process_uploaded_file(content, safe_filename)

            if result.success and result.matches:
                all_matches.extend(result.matches)
            elif result.error:
                errors.append(f"{safe_filename}: {result.error}")
        except Exception as e:
            safe_filename = sanitize_filename(file.filename or "unknown.html")
            logger.warning(f"Failed to process file {safe_filename}: {e}")
            errors.append(f"{safe_filename}: {str(e)}")

    if all_matches:
        combined_filename = ", ".join(filenames)
        return MatchAnalysisResponse(
            success=True,
            matches=all_matches,
            stats=all_matches[0] if all_matches else None,
            filename=combined_filename,
        )
    else:
        error_msg = "Failed to parse any matches from uploaded files"
        if errors:
            error_msg += ": " + "; ".join(errors)
        return MatchAnalysisResponse(
            success=False,
            error=error_msg,
            filename=", ".join(filenames) if filenames else "no files",
        )



@router.get(
    "/sample",
    response_model=MatchAnalysisResponse,
    summary="Get sample analysis",
    description="Returns a sample match analysis for testing purposes.",
)
@limiter.limit("60/minute")
async def get_sample_analysis(request: Request) -> MatchAnalysisResponse:
    """Get a sample match analysis for testing.

    Returns:
        Sample match statistics.
    """
    from app.models.match_stats import (
        BreakPointStats,
        MatchInfo,
        MatchStats,
        PlayerMatchStats,
        PointStats,
        RallyStats,
        ServeStats,
    )

    sample_serve = ServeStats(
        first_serve_in=25,
        first_serve_total=40,
        first_serve_pct=62.5,
        aces=3,
        double_faults=1,
        fastest_serve_kmh=195.0,
        avg_first_serve_kmh=175.0,
        avg_second_serve_kmh=130.0,
    )

    sample_rally = RallyStats(
        short_rallies_won=15,
        short_rallies_total=30,
        normal_rallies_won=8,
        normal_rallies_total=15,
        long_rallies_won=3,
        long_rallies_total=5,
        avg_rally_length=4.5,
    )

    sample_points = PointStats(
        winners=12,
        forced_errors=5,
        unforced_errors=8,
        net_points_won=4,
        net_points_total=6,
        points_on_first_serve_won=20,
        points_on_first_serve_total=25,
        points_on_second_serve_won=8,
        points_on_second_serve_total=15,
        return_points_won=15,
        return_points_total=35,
        return_winners=3,
        total_points_won=48,
    )

    sample_break = BreakPointStats(
        break_points_won=2,
        break_points_total=4,
        break_games_won=2,
        break_games_total=5,
        set_points_saved=0,
        match_points_saved=0,
    )

    sample_player = PlayerMatchStats(
        name="Sample Player",
        serve=sample_serve,
        rally=sample_rally,
        points=sample_points,
        break_points=sample_break,
    )

    return MatchAnalysisResponse(
        success=True,
        stats=MatchStats(
            info=MatchInfo(
                player1_name="Roger Federer",
                player2_name="Rafael Nadal",
                score="6-4 7-5",
                tournament="Sample Tournament",
                duration="1:45:00",
                real_duration="2:30:00",
            ),
            player1=sample_player,
            player2=PlayerMatchStats(
                name="Rafael Nadal",
                serve=sample_serve,
                rally=sample_rally,
                points=PointStats(
                    winners=10,
                    forced_errors=7,
                    unforced_errors=10,
                    net_points_won=2,
                    net_points_total=4,
                    points_on_first_serve_won=18,
                    points_on_first_serve_total=28,
                    points_on_second_serve_won=6,
                    points_on_second_serve_total=12,
                    return_points_won=12,
                    return_points_total=30,
                    return_winners=2,
                    total_points_won=42,
                ),
                break_points=BreakPointStats(
                    break_points_won=1,
                    break_points_total=3,
                    break_games_won=1,
                    break_games_total=5,
                    set_points_saved=1,
                    match_points_saved=0,
                ),
            ),
        ),
        filename="sample_match.html",
    )


@router.post(
    "/ai-insights",
    summary="Get AI coaching analysis for a match",
    description="Send match data to get AI-powered tennis coaching insights.",
)
@limiter.limit("3/minute")
async def get_ai_insights(request: Request, match_data: dict = Body(...)) -> dict:
    """Get AI analysis for a specific match.

    Args:
        match_data: Dictionary containing match info and player stats.

    Returns:
        AI-generated coaching analysis.
    """
    try:
        analysis = await analyze_match(match_data)
        return {"success": True, "analysis": analysis}
    except ValueError as e:
        logger.warning(f"AI analysis config error: {e}")
        return {"success": False, "error": str(e)}
    except Exception as e:
        logger.error(f"AI analysis failed: {e}")
        return {"success": False, "error": "AI analysis failed. Please try again later."}

