"""bAUTO Super Admin: master data (categories, brands, models, features, banners) + overview."""

from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from core.db import get_session
from core.models import AdminUser, AutoBanner, AutoBrand, AutoCategory, AutoFeature, AutoModel, AutoPartnerProfile, AutoVehicle
from shared.admin.routes import get_current_admin
from modules.immo.common import slugify

router = APIRouter(prefix="/admin/auto", tags=["admin-auto"])


class CategoryIn(BaseModel):
    name_fr: str = Field(..., min_length=2, max_length=120)
    name_en: str = Field(..., min_length=2, max_length=120)
    image: Optional[str] = Field(None, max_length=500)
    sort_order: int = 0
    is_active: bool = True


class BrandIn(BaseModel):
    name: str = Field(..., min_length=1, max_length=120)
    logo: Optional[str] = Field(None, max_length=500)
    is_popular: bool = False
    sort_order: int = 0
    is_active: bool = True


class ModelIn(BaseModel):
    brand_id: str
    name: str = Field(..., min_length=1, max_length=120)
    variants: list[str] = Field(default_factory=list, max_length=50)
    sort_order: int = 0
    is_active: bool = True


class FeatureIn(BaseModel):
    name_fr: str = Field(..., min_length=2, max_length=120)
    name_en: str = Field(..., min_length=2, max_length=120)
    sort_order: int = 0
    is_active: bool = True


class BannerIn(BaseModel):
    title_fr: str = Field(..., min_length=2, max_length=160)
    title_en: Optional[str] = Field(None, max_length=160)
    subtitle_fr: Optional[str] = Field(None, max_length=300)
    subtitle_en: Optional[str] = Field(None, max_length=300)
    image: str = Field(..., min_length=5, max_length=500)
    cta_fr: Optional[str] = Field(None, max_length=60)
    cta_en: Optional[str] = Field(None, max_length=60)
    cta_url: Optional[str] = Field(None, max_length=300)
    sort_order: int = 0
    is_active: bool = True


def _row(o) -> dict:
    return {c.name: getattr(o, c.name) for c in o.__table__.columns if c.name not in ("created_at", "updated_at")}


# path → (model, input schema, slug source field or None)
RESOURCES = {
    "categories": (AutoCategory, CategoryIn, "name_fr"), "brands": (AutoBrand, BrandIn, "name"),
    "models": (AutoModel, ModelIn, "name"), "features": (AutoFeature, FeatureIn, "name_en"), "banners": (AutoBanner, BannerIn, None),
}


async def _commit(session: AsyncSession) -> None:
    try:
        await session.commit()
    except IntegrityError as e:
        await session.rollback()
        msg = str(e.orig).lower()
        raise HTTPException(409 if "unique" in msg or "duplicate" in msg else 422, "An item with this name already exists" if "unique" in msg or "duplicate" in msg else "Invalid linked value")


def _register(path: str, Model, Schema, slug_from: Optional[str]):
    @router.get(f"/{path}", name=f"auto_list_{path}")
    async def list_(admin: AdminUser = Depends(get_current_admin), session: AsyncSession = Depends(get_session)):
        return [_row(o) for o in (await session.execute(select(Model).order_by(Model.sort_order))).scalars()]

    @router.post(f"/{path}", status_code=201, name=f"auto_create_{path}")
    async def create(body: Schema, admin: AdminUser = Depends(get_current_admin), session: AsyncSession = Depends(get_session)):  # type: ignore[valid-type]
        o = Model(**body.model_dump())
        if slug_from:
            o.slug = slugify(getattr(body, slug_from))
        session.add(o)
        await _commit(session)
        return _row(o)

    @router.patch(f"/{path}/{{item_id}}", name=f"auto_update_{path}")
    async def update(item_id: str, body: Schema, admin: AdminUser = Depends(get_current_admin), session: AsyncSession = Depends(get_session)):  # type: ignore[valid-type]
        o = await session.get(Model, item_id)
        if not o:
            raise HTTPException(404, "Not found")
        for k, v in body.model_dump().items():
            setattr(o, k, v)
        await _commit(session)
        return _row(o)

    @router.delete(f"/{path}/{{item_id}}", name=f"auto_delete_{path}")
    async def delete(item_id: str, admin: AdminUser = Depends(get_current_admin), session: AsyncSession = Depends(get_session)):
        o = await session.get(Model, item_id)
        if not o:
            raise HTTPException(404, "Not found")
        if Model in (AutoCategory, AutoBrand, AutoModel):
            col = {AutoCategory: AutoVehicle.category_id, AutoBrand: AutoVehicle.brand_id, AutoModel: AutoVehicle.model_id}[Model]
            if (await session.execute(select(AutoVehicle.id).where(col == item_id).limit(1))).first():
                raise HTTPException(409, "In use by vehicles — deactivate it instead")
        await session.delete(o)
        await _commit(session)
        return {"ok": True}


for _p, (_m, _s, _f) in RESOURCES.items():
    _register(_p, _m, _s, _f)


@router.get("/dashboard")
async def dashboard(admin: AdminUser = Depends(get_current_admin), session: AsyncSession = Depends(get_session)):
    by_status = dict((await session.execute(select(AutoVehicle.status, func.count()).group_by(AutoVehicle.status))).all())
    partners = dict((await session.execute(select(AutoPartnerProfile.kind, func.count()).group_by(AutoPartnerProfile.kind))).all())
    return {"vehicles_by_status": by_status, "dealers": partners.get("dealer", 0), "brokers": partners.get("broker", 0),
            "brands": (await session.execute(select(func.count()).select_from(AutoBrand))).scalar_one()}
