export const CMS_SCHEMA_VERSION = 1;
export const CONFIG_VERSION = 1;
export const NOTION_API_VERSION = "2025-09-03";
export const SOURCE_ENV = { Content:"NOTION_CONTENT_DATABASE_ID", Journey:"NOTION_JOURNEY_DATABASE_ID", JourneyPhoto:"NOTION_JOURNEY_PHOTO_DATABASE_ID", About:"NOTION_ABOUT_DATABASE_ID" };
const select = names => ({ select:{ options:names.map(name=>({name})) } });
const text=()=>({rich_text:{}}), title=()=>({title:{}}), date=()=>({date:{}}), number=()=>({number:{format:"number"}}), checkbox=()=>({checkbox:{}}), url=()=>({url:{}});
export function schemaDefinitions(journeyId="__JOURNEY_DATA_SOURCE_ID__") {
  return {
    Content: { Title:title(), ContentType:select(["blog","product"]), Language:select(["zh","en"]), Slug:text(), Summary:text(), Date:date(), Tags:{multi_select:{options:[{name:"技术分享"},{name:"个人思考"},{name:"旅程游记"}]}}, Published:checkbox(), Featured:checkbox(), CoverImage:{files:{}}, CoverAlt:text(), Status:select(["completed","active","planned"]), ProductUrl:url(), SEOTitle:text(), SEODescription:text() },
    Journey: { Title:title(), Language:select(["zh","en"]), Slug:text(), Type:select(["album","vlog","anime-edit","travel-note"]), Date:date(), Place:text(), Summary:text(), Feeling:text(), ShootingNote:text(), CoverImageUrl:url(), CoverWidth:number(), CoverHeight:number(), VideoUrl:url(), Published:checkbox() },
    JourneyPhoto: { Name:title(), Journey:{relation:{data_source_id:journeyId,type:"single_property",single_property:{}}}, ImageUrl:url(), ImageWidth:number(), ImageHeight:number(), Alt:text(), Order:number(), Published:checkbox(), Caption:text(), Location:text(), ShootingNote:text(), CapturedAt:date(), CapturedDate:date(), TimeSource:select(["manual","exif"]) },
    About: { Title:title(), SectionType:select(["profile","timeline","highlight"]), Language:select(["zh","en"]), Published:checkbox(), Headline:text(), Subheadline:text(), Intro:text(), Period:date(), Place:text(), Description:text(), ItemType:select(["education","work","project","photography","vlog","anime-edit"]) }
  };
}
export function schemaProblems(name, actual, journeyId) {
  const problems=[];
  for (const [key,definition] of Object.entries(schemaDefinitions(journeyId)[name])) {
    const expected=Object.keys(definition)[0],property=actual?.[key];
    if(!property) problems.push(name+"."+key+" is missing");
    else if(property.type!==expected) problems.push(name+"."+key+" must be "+expected+", found "+property.type);
    else if(expected==="relation" && journeyId && property.relation?.data_source_id!==journeyId) problems.push(name+"."+key+" points to a different Journey data source");
    else if(expected==="select") {
      const options=new Set((property.select?.options||[]).map(x=>x.name));
      for(const option of definition.select.options) if(!options.has(option.name)) problems.push(name+"."+key+" is missing select option "+option.name);
    }
  }
  return problems;
}
