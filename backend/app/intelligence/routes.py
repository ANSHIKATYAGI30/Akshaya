from fastapi import APIRouter, HTTPException

from app.intelligence.allocator import (
    generate_allocation_recommendation,
    get_intelligence_status,
    get_selectable_context,
)
from app.intelligence.schemas import (
    AllocationRecommendationResponse,
    AllocationRecommendRequest,
    IntelligenceStatusResponse,
)

router = APIRouter(prefix="/api/intelligence", tags=["intelligence"])


@router.get("/status", response_model=IntelligenceStatusResponse)
def intelligence_status() -> IntelligenceStatusResponse:
    """Returns read-only AI configuration status without exposing any API secrets."""
    return get_intelligence_status()


@router.get("/context")
def intelligence_context() -> dict:
    """Returns real persisted tasks, workloads, device counts, and global constraints for selection."""
    return get_selectable_context()


@router.post("/recommend", response_model=AllocationRecommendationResponse)
def recommend_allocation(payload: AllocationRecommendRequest) -> AllocationRecommendationResponse:
    """Generates a read-only device recommendation for a task or custom specification."""
    try:
        return generate_allocation_recommendation(payload)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
