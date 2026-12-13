import { useNavigate } from 'react-router-dom';
import { NewOffer } from '../../types/types';
import { AppRoute, CITIES, CityLocation } from '../../const';
import OfferForm from '../../components/offer-form/offer-form';
import { useAppDispatch } from '../../hooks';
import { postOffer } from '../../store/action';

const emptyOffer: NewOffer = {
  title: '',
  description: '',
  city: { name: CITIES[0], location: CityLocation[CITIES[0]] },
  previewImage: '',
  images: [],
  isPremium: false,
  type: 'apartment',
  bedrooms: 1,
  maxAdults: 1,
  price: 0,
  goods: [],
  location: CityLocation[CITIES[0]],
};

const AddOffer = (): JSX.Element | null => {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();

  const handleFormSubmit = (offerData: NewOffer) => {
    void dispatch(postOffer(offerData)).then((result) => {
      if (postOffer.fulfilled.match(result)) {
        navigate(`${AppRoute.Property}/${result.payload.id}`);
      }
    });
  };

  return (
    <main className="page__main">
      <div className="container">
        <section>
          <h1>Add new offer</h1>
          <OfferForm offer={emptyOffer} onSubmit={handleFormSubmit} />
        </section>
      </div>
    </main>
  );};

export default AddOffer;
