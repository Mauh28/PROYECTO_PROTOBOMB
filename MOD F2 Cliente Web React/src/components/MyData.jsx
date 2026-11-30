import React, {Fragment, useState, useEffect} from 'react';

const API_URL = 'http://localhost:3010/users2';
//const API_URL = 'http://192.168.137.7:3010/users2';

export default function MyData() {
  const [posts, setPosts] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    // Define an async function inside the effect
    const fetchData = async () => {
      try {
        const response = await fetch(API_URL);
        if (!response.ok) { // Check for HTTP errors (e.g., 404)
          throw new Error(`HTTP error! status: ${response.status}`);
        }
        const data = await response.json(); // Parse the response body as JSON
        setPosts(data);
        setError(null);
      } catch (err) {
        setError(err.message);
      } finally {
        setIsLoading(false);
      }
    };

    fetchData(); // Call the async function
  }, []); // Empty dependency array ensures this runs once when mounted

  if (isLoading) {
    return <div>Loading posts...</div>;
  }

  if (error) {
    return <div>Error: {error}</div>;
  }

  return (
    <div>
      <h1>Posts</h1>
      <ul>
        {posts.map((post) => (
          <li key={post.id}>
            <h2>{post.dato}</h2>
            <p>{post.segundo}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}


/*
export default function MyData () {

  const [datos,setDatos] = useState(0)

  useEffect(() => {
    // Side effect logic: set up a timer
    const intervalId = setInterval(() => {
      setDatos(prevCount => prevCount + 2); // Use functional update for count
    }, 1000);

    // Cleanup function: runs before the next effect or unmount
    return () => {
      clearInterval(intervalId);
    };
  }, []); // Empty dependency array means it runs once on mount
  
  return (
    <div className="row">
      <p> Data: </p>
      <p> {datos} </p>
    </div>
  );
};
*/