from fastapi import APIRouter, Depends

from ...config import Settings
from ...deps import get_app_settings
from ...ml.models import model_status

router = APIRouter(tags=["ml"])


@router.get("/ml/models")
def list_models(settings: Settings = Depends(get_app_settings)) -> dict[str, object]:
    return {"models": model_status(settings)}
